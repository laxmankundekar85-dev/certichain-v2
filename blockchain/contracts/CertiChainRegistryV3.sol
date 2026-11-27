// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

/**
 * @title CertiChainRegistryV3
 * @author CertiChain V3 Team
 * @notice Multi-institution, multi-issuer credential registry with full lifecycle
 *         state machine and domain-separated Merkle batch anchoring.
 * @dev Non-upgradeable, versioned registry. Never stores student PII on-chain.
 */
contract CertiChainRegistryV3 is AccessControl, Pausable, ReentrancyGuard {
    // ─── Roles ────────────────────────────────────────────────────────
    bytes32 public constant PLATFORM_ADMIN_ROLE = keccak256("PLATFORM_ADMIN_ROLE");
    bytes32 public constant INSTITUTION_ADMIN_ROLE = keccak256("INSTITUTION_ADMIN_ROLE");
    bytes32 public constant AUTHORIZED_ISSUER_ROLE = keccak256("AUTHORIZED_ISSUER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    bytes32 public constant MERKLE_LEAF_DOMAIN = keccak256("CERTICHAIN_V3_MERKLE_LEAF");

    // ─── Enums ────────────────────────────────────────────────────────
    enum InstitutionStatus {
        NONE,
        PENDING,
        APPROVED,
        SUSPENDED
    }

    enum IssuerStatus {
        NONE,
        ACTIVE,
        SUSPENDED,
        REVOKED
    }

    enum CredentialStatus {
        NONE,
        ACTIVE,
        SUSPENDED,
        REVOKED,
        EXPIRED,
        SUPERSEDED
    }

    // ─── Structs ──────────────────────────────────────────────────────
    struct Institution {
        bytes32 institutionId;
        address adminWallet;
        InstitutionStatus status;
        uint32 authorizedIssuerCount;
        uint64 registeredAt;
        uint64 approvedAt;
    }

    struct IssuerRecord {
        bytes32 institutionId;
        IssuerStatus status;
        uint64 authorizedAt;
        uint64 updatedAt;
    }

    struct Credential {
        bytes32 credentialId;
        bytes32 credentialHash;
        bytes32 institutionId;
        address issuedBy;
        uint64 issuedAt;
        uint64 expiresAt;
        CredentialStatus status;
        bytes32 replacementCredentialId;
        bytes32 metadataHash;
    }

    struct BatchRoot {
        bytes32 batchId;
        bytes32 institutionId;
        bytes32 merkleRoot;
        address registeredBy;
        uint64 registeredAt;
        bool revoked;
    }

    // ─── Storage ──────────────────────────────────────────────────────
    mapping(bytes32 => Institution) private _institutions;
    mapping(address => bytes32) private _adminToInstitution;
    mapping(address => IssuerRecord) private _issuers;
    mapping(bytes32 => Credential) private _credentials;
    mapping(bytes32 => BatchRoot) private _batchRoots;

    // ─── Events (No PII) ──────────────────────────────────────────────
    event InstitutionRegistered(
        bytes32 indexed institutionId,
        address indexed adminWallet,
        uint64 timestamp
    );
    event InstitutionApproved(
        bytes32 indexed institutionId,
        address indexed approvedBy,
        uint64 timestamp
    );
    event InstitutionSuspended(
        bytes32 indexed institutionId,
        address indexed actor,
        uint64 timestamp
    );
    event InstitutionReactivated(
        bytes32 indexed institutionId,
        address indexed actor,
        uint64 timestamp
    );
    event InstitutionAdminUpdated(
        bytes32 indexed institutionId,
        address indexed oldAdmin,
        address indexed newAdmin,
        uint64 timestamp
    );

    event IssuerAuthorized(
        bytes32 indexed institutionId,
        address indexed issuer,
        address indexed actor,
        uint64 timestamp
    );
    event IssuerSuspended(
        bytes32 indexed institutionId,
        address indexed issuer,
        address indexed actor,
        uint64 timestamp
    );
    event IssuerReactivated(
        bytes32 indexed institutionId,
        address indexed issuer,
        address indexed actor,
        uint64 timestamp
    );
    event IssuerRevoked(
        bytes32 indexed institutionId,
        address indexed issuer,
        address indexed actor,
        uint64 timestamp
    );

    event CredentialIssued(
        bytes32 indexed credentialId,
        bytes32 indexed institutionId,
        bytes32 credentialHash,
        address indexed issuedBy,
        uint64 expiresAt,
        uint64 timestamp
    );
    event CredentialSuspended(
        bytes32 indexed credentialId,
        bytes32 indexed institutionId,
        address indexed actor,
        bytes32 reasonHash,
        uint64 timestamp
    );
    event CredentialReinstated(
        bytes32 indexed credentialId,
        bytes32 indexed institutionId,
        address indexed actor,
        uint64 timestamp
    );
    event CredentialRevoked(
        bytes32 indexed credentialId,
        bytes32 indexed institutionId,
        address indexed actor,
        bytes32 reasonHash,
        uint64 timestamp
    );
    event CredentialSuperseded(
        bytes32 indexed oldCredentialId,
        bytes32 indexed newCredentialId,
        bytes32 indexed institutionId,
        address actor,
        uint64 timestamp
    );

    event BatchRootRegistered(
        bytes32 indexed batchId,
        bytes32 indexed institutionId,
        bytes32 merkleRoot,
        address indexed registeredBy,
        uint64 timestamp
    );
    event BatchRootRevoked(
        bytes32 indexed batchId,
        bytes32 indexed institutionId,
        address indexed actor,
        uint64 timestamp
    );

    event ContractPaused(address indexed actor, uint64 timestamp);
    event ContractUnpaused(address indexed actor, uint64 timestamp);

    // ─── Custom Errors ────────────────────────────────────────────────
    error InvalidAddress();
    error InvalidIdentifier();
    error InvalidHash();
    error InvalidExpiry();
    error InstitutionAlreadyExists(bytes32 institutionId);
    error InstitutionNotFound(bytes32 institutionId);
    error InstitutionNotApproved(bytes32 institutionId);
    error IssuerAlreadyActive(address issuer);
    error IssuerNotFound(address issuer);
    error IssuerRevokedPermanently(address issuer);
    error IssuerNotAuthorizedForInstitution(address issuer, bytes32 institutionId);
    error UnauthorizedInstitutionManager(address actor, bytes32 institutionId);
    error CredentialAlreadyExists(bytes32 credentialId);
    error CredentialNotFound(bytes32 credentialId);
    error InvalidStatusTransition(CredentialStatus from, CredentialStatus to);
    error BatchAlreadyExists(bytes32 batchId);
    error BatchNotFound(bytes32 batchId);
    error BatchAlreadyRevoked(bytes32 batchId);

    // ─── Constructor ──────────────────────────────────────────────────
    constructor(address initialAdmin) {
        if (initialAdmin == address(0)) revert InvalidAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, initialAdmin);
        _grantRole(PLATFORM_ADMIN_ROLE, initialAdmin);
        _grantRole(PAUSER_ROLE, initialAdmin);
    }

    // ─── Institution Management ───────────────────────────────────────
    function registerInstitution(bytes32 institutionId, address adminWallet)
        external
        onlyRole(PLATFORM_ADMIN_ROLE)
        whenNotPaused
    {
        if (institutionId == bytes32(0)) revert InvalidIdentifier();
        if (adminWallet == address(0)) revert InvalidAddress();
        if (_institutions[institutionId].status != InstitutionStatus.NONE) {
            revert InstitutionAlreadyExists(institutionId);
        }
        if (_adminToInstitution[adminWallet] != bytes32(0)) {
            revert InvalidAddress();
        }

        _institutions[institutionId] = Institution({
            institutionId: institutionId,
            adminWallet: adminWallet,
            status: InstitutionStatus.PENDING,
            authorizedIssuerCount: 0,
            registeredAt: uint64(block.timestamp),
            approvedAt: 0
        });
        _adminToInstitution[adminWallet] = institutionId;

        emit InstitutionRegistered(institutionId, adminWallet, uint64(block.timestamp));
    }

    function approveInstitution(bytes32 institutionId)
        external
        onlyRole(PLATFORM_ADMIN_ROLE)
        whenNotPaused
    {
        Institution storage inst = _requireInstitution(institutionId);
        inst.status = InstitutionStatus.APPROVED;
        if (inst.approvedAt == 0) {
            inst.approvedAt = uint64(block.timestamp);
        }
        _grantRole(INSTITUTION_ADMIN_ROLE, inst.adminWallet);

        emit InstitutionApproved(institutionId, msg.sender, uint64(block.timestamp));
    }

    function suspendInstitution(bytes32 institutionId)
        external
        onlyRole(PLATFORM_ADMIN_ROLE)
        whenNotPaused
    {
        Institution storage inst = _requireInstitution(institutionId);
        inst.status = InstitutionStatus.SUSPENDED;
        if (hasRole(INSTITUTION_ADMIN_ROLE, inst.adminWallet)) {
            _revokeRole(INSTITUTION_ADMIN_ROLE, inst.adminWallet);
        }

        emit InstitutionSuspended(institutionId, msg.sender, uint64(block.timestamp));
    }

    function reactivateInstitution(bytes32 institutionId)
        external
        onlyRole(PLATFORM_ADMIN_ROLE)
        whenNotPaused
    {
        Institution storage inst = _requireInstitution(institutionId);
        inst.status = InstitutionStatus.APPROVED;
        _grantRole(INSTITUTION_ADMIN_ROLE, inst.adminWallet);

        emit InstitutionReactivated(institutionId, msg.sender, uint64(block.timestamp));
    }

    function updateInstitutionAdmin(bytes32 institutionId, address newAdminWallet)
        external
        onlyRole(PLATFORM_ADMIN_ROLE)
        whenNotPaused
    {
        if (newAdminWallet == address(0)) revert InvalidAddress();
        if (_adminToInstitution[newAdminWallet] != bytes32(0)) revert InvalidAddress();

        Institution storage inst = _requireInstitution(institutionId);
        address oldAdmin = inst.adminWallet;
        delete _adminToInstitution[oldAdmin];
        if (hasRole(INSTITUTION_ADMIN_ROLE, oldAdmin)) {
            _revokeRole(INSTITUTION_ADMIN_ROLE, oldAdmin);
        }

        inst.adminWallet = newAdminWallet;
        _adminToInstitution[newAdminWallet] = institutionId;
        if (inst.status == InstitutionStatus.APPROVED) {
            _grantRole(INSTITUTION_ADMIN_ROLE, newAdminWallet);
        }

        emit InstitutionAdminUpdated(institutionId, oldAdmin, newAdminWallet, uint64(block.timestamp));
    }

    // ─── Issuer Authorization ─────────────────────────────────────────
    function authorizeIssuer(bytes32 institutionId, address issuerWallet)
        external
        whenNotPaused
    {
        if (issuerWallet == address(0)) revert InvalidAddress();
        Institution storage inst = _requireApprovedInstitution(institutionId);
        _requireInstitutionManager(institutionId);

        IssuerRecord storage rec = _issuers[issuerWallet];
        if (rec.status == IssuerStatus.REVOKED) {
            revert IssuerRevokedPermanently(issuerWallet);
        }
        if (rec.status == IssuerStatus.ACTIVE) {
            revert IssuerAlreadyActive(issuerWallet);
        }
        if (rec.institutionId != bytes32(0) && rec.institutionId != institutionId) {
            revert IssuerNotAuthorizedForInstitution(issuerWallet, institutionId);
        }

        uint64 nowTs = uint64(block.timestamp);
        if (rec.status == IssuerStatus.NONE) {
            inst.authorizedIssuerCount += 1;
            rec.authorizedAt = nowTs;
        }
        rec.institutionId = institutionId;
        rec.status = IssuerStatus.ACTIVE;
        rec.updatedAt = nowTs;

        _grantRole(AUTHORIZED_ISSUER_ROLE, issuerWallet);

        emit IssuerAuthorized(institutionId, issuerWallet, msg.sender, nowTs);
    }

    function suspendIssuer(bytes32 institutionId, address issuerWallet)
        external
        whenNotPaused
    {
        _requireInstitution(institutionId);
        _requireInstitutionManager(institutionId);

        IssuerRecord storage rec = _issuers[issuerWallet];
        if (rec.institutionId != institutionId || rec.status == IssuerStatus.NONE) {
            revert IssuerNotFound(issuerWallet);
        }
        if (rec.status == IssuerStatus.REVOKED) {
            revert IssuerRevokedPermanently(issuerWallet);
        }

        rec.status = IssuerStatus.SUSPENDED;
        rec.updatedAt = uint64(block.timestamp);
        if (hasRole(AUTHORIZED_ISSUER_ROLE, issuerWallet)) {
            _revokeRole(AUTHORIZED_ISSUER_ROLE, issuerWallet);
        }

        emit IssuerSuspended(institutionId, issuerWallet, msg.sender, uint64(block.timestamp));
    }

    function reactivateIssuer(bytes32 institutionId, address issuerWallet)
        external
        whenNotPaused
    {
        _requireApprovedInstitution(institutionId);
        _requireInstitutionManager(institutionId);

        IssuerRecord storage rec = _issuers[issuerWallet];
        if (rec.institutionId != institutionId || rec.status == IssuerStatus.NONE) {
            revert IssuerNotFound(issuerWallet);
        }
        if (rec.status == IssuerStatus.REVOKED) {
            revert IssuerRevokedPermanently(issuerWallet);
        }

        rec.status = IssuerStatus.ACTIVE;
        rec.updatedAt = uint64(block.timestamp);
        _grantRole(AUTHORIZED_ISSUER_ROLE, issuerWallet);

        emit IssuerReactivated(institutionId, issuerWallet, msg.sender, uint64(block.timestamp));
    }

    function revokeIssuer(bytes32 institutionId, address issuerWallet)
        external
        whenNotPaused
    {
        Institution storage inst = _requireInstitution(institutionId);
        _requireInstitutionManager(institutionId);

        IssuerRecord storage rec = _issuers[issuerWallet];
        if (rec.institutionId != institutionId || rec.status == IssuerStatus.NONE) {
            revert IssuerNotFound(issuerWallet);
        }

        if (rec.status != IssuerStatus.REVOKED && inst.authorizedIssuerCount > 0) {
            inst.authorizedIssuerCount -= 1;
        }
        rec.status = IssuerStatus.REVOKED;
        rec.updatedAt = uint64(block.timestamp);
        if (hasRole(AUTHORIZED_ISSUER_ROLE, issuerWallet)) {
            _revokeRole(AUTHORIZED_ISSUER_ROLE, issuerWallet);
        }

        emit IssuerRevoked(institutionId, issuerWallet, msg.sender, uint64(block.timestamp));
    }

    // ─── Credential Lifecycle ─────────────────────────────────────────
    function issueCredential(
        bytes32 credentialId,
        bytes32 credentialHash,
        bytes32 institutionId,
        uint64 expiresAt,
        bytes32 metadataHash
    ) external nonReentrant whenNotPaused {
        _issueInternal(credentialId, credentialHash, institutionId, expiresAt, metadataHash);
    }

    function suspendCredential(bytes32 credentialId, bytes32 reasonHash)
        external
        whenNotPaused
    {
        Credential storage cred = _requireCredential(credentialId);
        _requireInstitutionManager(cred.institutionId);

        if (cred.status != CredentialStatus.ACTIVE) {
            revert InvalidStatusTransition(cred.status, CredentialStatus.SUSPENDED);
        }

        cred.status = CredentialStatus.SUSPENDED;
        emit CredentialSuspended(
            credentialId,
            cred.institutionId,
            msg.sender,
            reasonHash,
            uint64(block.timestamp)
        );
    }

    function reinstateCredential(bytes32 credentialId) external whenNotPaused {
        Credential storage cred = _requireCredential(credentialId);
        _requireInstitutionManager(cred.institutionId);

        if (cred.status != CredentialStatus.SUSPENDED) {
            revert InvalidStatusTransition(cred.status, CredentialStatus.ACTIVE);
        }

        cred.status = CredentialStatus.ACTIVE;
        emit CredentialReinstated(
            credentialId,
            cred.institutionId,
            msg.sender,
            uint64(block.timestamp)
        );
    }

    function revokeCredential(bytes32 credentialId, bytes32 reasonHash)
        external
        whenNotPaused
    {
        Credential storage cred = _requireCredential(credentialId);
        _requireCredentialActor(cred.institutionId);

        if (cred.status == CredentialStatus.REVOKED) {
            revert InvalidStatusTransition(cred.status, CredentialStatus.REVOKED);
        }

        cred.status = CredentialStatus.REVOKED;
        emit CredentialRevoked(
            credentialId,
            cred.institutionId,
            msg.sender,
            reasonHash,
            uint64(block.timestamp)
        );
    }

    function supersedeCredential(
        bytes32 oldCredentialId,
        bytes32 newCredentialId,
        bytes32 newCredentialHash,
        uint64 newExpiresAt,
        bytes32 newMetadataHash
    ) external nonReentrant whenNotPaused {
        Credential storage oldCred = _requireCredential(oldCredentialId);
        _requireInstitutionManager(oldCred.institutionId);

        if (
            oldCred.status == CredentialStatus.REVOKED ||
            oldCred.status == CredentialStatus.SUPERSEDED
        ) {
            revert InvalidStatusTransition(oldCred.status, CredentialStatus.SUPERSEDED);
        }

        oldCred.status = CredentialStatus.SUPERSEDED;
        oldCred.replacementCredentialId = newCredentialId;

        _issueInternal(
            newCredentialId,
            newCredentialHash,
            oldCred.institutionId,
            newExpiresAt,
            newMetadataHash
        );

        emit CredentialSuperseded(
            oldCredentialId,
            newCredentialId,
            oldCred.institutionId,
            msg.sender,
            uint64(block.timestamp)
        );
    }

    // ─── Merkle Batch Anchoring ───────────────────────────────────────
    function registerBatchRoot(
        bytes32 batchId,
        bytes32 institutionId,
        bytes32 merkleRoot
    ) external nonReentrant whenNotPaused {
        if (batchId == bytes32(0)) revert InvalidIdentifier();
        if (merkleRoot == bytes32(0)) revert InvalidHash();
        if (_batchRoots[batchId].registeredAt != 0) revert BatchAlreadyExists(batchId);

        _requireApprovedInstitution(institutionId);
        _requireCredentialActor(institutionId);

        uint64 nowTs = uint64(block.timestamp);
        _batchRoots[batchId] = BatchRoot({
            batchId: batchId,
            institutionId: institutionId,
            merkleRoot: merkleRoot,
            registeredBy: msg.sender,
            registeredAt: nowTs,
            revoked: false
        });

        emit BatchRootRegistered(batchId, institutionId, merkleRoot, msg.sender, nowTs);
    }

    function revokeBatchRoot(bytes32 batchId) external whenNotPaused {
        BatchRoot storage root = _batchRoots[batchId];
        if (root.registeredAt == 0) revert BatchNotFound(batchId);
        if (root.revoked) revert BatchAlreadyRevoked(batchId);

        _requireInstitutionManager(root.institutionId);

        root.revoked = true;
        emit BatchRootRevoked(batchId, root.institutionId, msg.sender, uint64(block.timestamp));
    }

    function verifyBatchProof(
        bytes32 batchId,
        bytes32 institutionId,
        bytes32 credentialId,
        bytes32 credentialHash,
        bytes32[] calldata proof
    ) external view returns (bool) {
        BatchRoot storage root = _batchRoots[batchId];
        if (root.registeredAt == 0 || root.revoked || root.institutionId != institutionId) {
            return false;
        }
        // If an individual credential record exists and is not ACTIVE (or expired), fail verification
        Credential storage cred = _credentials[credentialId];
        if (cred.issuedAt != 0) {
            if (cred.status != CredentialStatus.ACTIVE) return false;
            if (cred.expiresAt != 0 && block.timestamp > cred.expiresAt) return false;
        }

        bytes32 leaf = keccak256(
            bytes.concat(
                keccak256(
                    abi.encode(
                        MERKLE_LEAF_DOMAIN,
                        institutionId,
                        batchId,
                        credentialId,
                        credentialHash
                    )
                )
            )
        );
        return MerkleProof.verifyCalldata(proof, root.merkleRoot, leaf);
    }

    // ─── View Functions ───────────────────────────────────────────────
    function getInstitution(bytes32 institutionId) external view returns (Institution memory) {
        return _requireInstitution(institutionId);
    }

    function isInstitutionAuthorized(bytes32 institutionId) external view returns (bool) {
        return _institutions[institutionId].status == InstitutionStatus.APPROVED;
    }

    function isAuthorizedIssuer(address wallet) external view returns (bool) {
        IssuerRecord storage rec = _issuers[wallet];
        if (rec.status != IssuerStatus.ACTIVE) return false;
        return _institutions[rec.institutionId].status == InstitutionStatus.APPROVED &&
            hasRole(AUTHORIZED_ISSUER_ROLE, wallet);
    }

    function getIssuerInstitution(address wallet) external view returns (bytes32, IssuerStatus) {
        IssuerRecord storage rec = _issuers[wallet];
        return (rec.institutionId, rec.status);
    }

    function getCredential(bytes32 credentialId) external view returns (Credential memory) {
        return _requireCredential(credentialId);
    }

    function verifyCredential(bytes32 credentialId, bytes32 credentialHash)
        external
        view
        returns (bool valid, CredentialStatus effectiveStatus)
    {
        Credential storage cred = _credentials[credentialId];
        if (cred.issuedAt == 0) {
            return (false, CredentialStatus.NONE);
        }
        if (cred.status == CredentialStatus.ACTIVE && cred.expiresAt != 0 && block.timestamp > cred.expiresAt) {
            return (false, CredentialStatus.EXPIRED);
        }
        bool ok = cred.status == CredentialStatus.ACTIVE && cred.credentialHash == credentialHash;
        return (ok, cred.status);
    }

    function getBatchRoot(bytes32 batchId) external view returns (BatchRoot memory) {
        BatchRoot storage root = _batchRoots[batchId];
        if (root.registeredAt == 0) revert BatchNotFound(batchId);
        return root;
    }

    // ─── Emergency Controls ───────────────────────────────────────────
    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
        emit ContractPaused(msg.sender, uint64(block.timestamp));
    }

    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
        emit ContractUnpaused(msg.sender, uint64(block.timestamp));
    }

    // ─── Internal Helpers ─────────────────────────────────────────────
    function _issueInternal(
        bytes32 credentialId,
        bytes32 credentialHash,
        bytes32 institutionId,
        uint64 expiresAt,
        bytes32 metadataHash
    ) internal {
        if (credentialId == bytes32(0)) revert InvalidIdentifier();
        if (credentialHash == bytes32(0)) revert InvalidHash();
        if (expiresAt != 0 && expiresAt <= block.timestamp) revert InvalidExpiry();
        if (_credentials[credentialId].issuedAt != 0) {
            revert CredentialAlreadyExists(credentialId);
        }

        _requireApprovedInstitution(institutionId);
        _requireCredentialActor(institutionId);

        uint64 nowTs = uint64(block.timestamp);
        _credentials[credentialId] = Credential({
            credentialId: credentialId,
            credentialHash: credentialHash,
            institutionId: institutionId,
            issuedBy: msg.sender,
            issuedAt: nowTs,
            expiresAt: expiresAt,
            status: CredentialStatus.ACTIVE,
            replacementCredentialId: bytes32(0),
            metadataHash: metadataHash
        });

        emit CredentialIssued(
            credentialId,
            institutionId,
            credentialHash,
            msg.sender,
            expiresAt,
            nowTs
        );
    }

    function _requireInstitution(bytes32 institutionId)
        internal
        view
        returns (Institution storage inst)
    {
        inst = _institutions[institutionId];
        if (inst.status == InstitutionStatus.NONE) revert InstitutionNotFound(institutionId);
    }

    function _requireApprovedInstitution(bytes32 institutionId)
        internal
        view
        returns (Institution storage inst)
    {
        inst = _requireInstitution(institutionId);
        if (inst.status != InstitutionStatus.APPROVED) {
            revert InstitutionNotApproved(institutionId);
        }
    }

    function _requireInstitutionManager(bytes32 institutionId) internal view {
        if (hasRole(PLATFORM_ADMIN_ROLE, msg.sender)) return;
        if (
            hasRole(INSTITUTION_ADMIN_ROLE, msg.sender) &&
            _adminToInstitution[msg.sender] == institutionId
        ) {
            return;
        }
        revert UnauthorizedInstitutionManager(msg.sender, institutionId);
    }

    function _requireCredentialActor(bytes32 institutionId) internal view {
        if (hasRole(PLATFORM_ADMIN_ROLE, msg.sender)) return;
        if (
            hasRole(INSTITUTION_ADMIN_ROLE, msg.sender) &&
            _adminToInstitution[msg.sender] == institutionId
        ) {
            return;
        }
        IssuerRecord storage rec = _issuers[msg.sender];
        if (
            hasRole(AUTHORIZED_ISSUER_ROLE, msg.sender) &&
            rec.status == IssuerStatus.ACTIVE &&
            rec.institutionId == institutionId
        ) {
            return;
        }
        revert IssuerNotAuthorizedForInstitution(msg.sender, institutionId);
    }

    function _requireCredential(bytes32 credentialId)
        internal
        view
        returns (Credential storage cred)
    {
        cred = _credentials[credentialId];
        if (cred.issuedAt == 0) revert CredentialNotFound(credentialId);
    }
}

