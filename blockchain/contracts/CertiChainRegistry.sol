// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

/**
 * @title CertiChainRegistry
 * @author CertiChain V2 Team
 * @notice Immutable registry for academic certificate hashes.
 *
 * This contract stores:
 * - Which institutions are approved to issue certificates
 * - Which wallet addresses are authorized issuers for each institution
 * - SHA-256 hash fingerprints of issued certificate PDFs
 * - Certificate status (ACTIVE / REVOKED)
 *
 * What this contract does NOT store:
 * - Student personal information
 * - Certificate PDF files
 * - Grades or academic records
 *
 * IMPORTANT: Solidity cannot read PDF files. The backend calculates
 * the SHA-256 hash and passes it here as a bytes32 value.
 */
contract CertiChainRegistry is AccessControl, Pausable {
    // ─── Roles ────────────────────────────────────────────────────────
    bytes32 public constant SUPER_ADMIN_ROLE = keccak256("SUPER_ADMIN_ROLE");
    bytes32 public constant INSTITUTION_ROLE = keccak256("INSTITUTION_ROLE");
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");

    // ─── Data Structures ──────────────────────────────────────────────
    enum InstitutionStatus { PENDING, APPROVED, SUSPENDED }
    enum CertificateStatus { ACTIVE, REVOKED }

    struct Institution {
        string name;
        string offChainId;      // PostgreSQL UUID for reference
        address adminWallet;
        InstitutionStatus status;
        uint256 registeredAt;
    }

    struct Certificate {
        string institutionId;   // Institution's offChainId
        bytes32 certHash;       // SHA-256 hash as bytes32 (keccak is different — we store raw SHA-256)
        address issuedBy;       // Issuer wallet address
        uint256 issuedAt;       // Unix timestamp
        CertificateStatus status;
        string revocationReason;
    }

    // ─── Storage ──────────────────────────────────────────────────────
    /// institutionKey (keccak256 of offChainId) → Institution
    mapping(bytes32 => Institution) private _institutions;

    /// certificateId (string) → Certificate
    mapping(string => Certificate) private _certificates;

    /// issuer wallet → institution key
    mapping(address => bytes32) private _issuerToInstitution;

    /// Track registered institution keys to prevent duplicates
    mapping(bytes32 => bool) private _institutionExists;

    /// Track registered certificate IDs
    mapping(string => bool) private _certificateExists;

    // ─── Events ───────────────────────────────────────────────────────
    event InstitutionRegistered(
        bytes32 indexed institutionKey,
        string offChainId,
        string name,
        address adminWallet
    );
    event InstitutionApproved(bytes32 indexed institutionKey, string name);
    event InstitutionSuspended(bytes32 indexed institutionKey, string name);
    event InstitutionReactivated(bytes32 indexed institutionKey, string name);
    event IssuerAuthorized(bytes32 indexed institutionKey, address indexed issuer);
    event IssuerRevoked(address indexed issuer, bytes32 indexed institutionKey);
    event CertificateIssued(
        string indexed certId,
        bytes32 certHash,
        address indexed issuedBy,
        string institutionId,
        uint256 timestamp
    );
    event CertificateRevoked(
        string indexed certId,
        address indexed revokedBy,
        string reason,
        uint256 timestamp
    );

    // ─── Custom Errors (gas-efficient vs require strings) ─────────────
    error NotAuthorized(string reason);
    error InstitutionAlreadyExists(bytes32 key);
    error InstitutionNotFound(bytes32 key);
    error InstitutionNotApproved(bytes32 key);
    error InstitutionSuspendedError(bytes32 key);
    error CertificateAlreadyExists(string certId);
    error CertificateNotFound(string certId);
    error CertificateAlreadyRevoked(string certId);
    error InvalidAddress();
    error InvalidHash();
    error EmptyString(string fieldName);

    // ─── Constructor ──────────────────────────────────────────────────
    /**
     * @param superAdmin Address to grant SUPER_ADMIN_ROLE.
     *                   This should be the backend deployer wallet.
     */
    constructor(address superAdmin) {
        if (superAdmin == address(0)) revert InvalidAddress();

        _grantRole(DEFAULT_ADMIN_ROLE, superAdmin);
        _grantRole(SUPER_ADMIN_ROLE, superAdmin);
    }

    // ─── Institution Management ───────────────────────────────────────

    /**
     * @notice Register a new institution. Starts in PENDING status.
     * @param offChainId  The PostgreSQL UUID of the institution.
     * @param name        Institution name.
     * @param adminWallet Ethereum address of the institution's admin wallet.
     */
    function registerInstitution(
        string calldata offChainId,
        string calldata name,
        address adminWallet
    ) external onlyRole(SUPER_ADMIN_ROLE) whenNotPaused {
        if (adminWallet == address(0)) revert InvalidAddress();
        if (bytes(offChainId).length == 0) revert EmptyString("offChainId");
        if (bytes(name).length == 0) revert EmptyString("name");

        bytes32 key = keccak256(abi.encodePacked(offChainId));
        if (_institutionExists[key]) revert InstitutionAlreadyExists(key);

        _institutions[key] = Institution({
            name: name,
            offChainId: offChainId,
            adminWallet: adminWallet,
            status: InstitutionStatus.PENDING,
            registeredAt: block.timestamp
        });
        _institutionExists[key] = true;

        emit InstitutionRegistered(key, offChainId, name, adminWallet);
    }

    /**
     * @notice Approve a registered institution.
     */
    function approveInstitution(string calldata offChainId)
        external
        onlyRole(SUPER_ADMIN_ROLE)
        whenNotPaused
    {
        bytes32 key = _requireInstitution(offChainId);
        Institution storage inst = _institutions[key];
        inst.status = InstitutionStatus.APPROVED;
        emit InstitutionApproved(key, inst.name);
    }

    /**
     * @notice Suspend an institution. Revokes INSTITUTION_ROLE from their wallet.
     */
    function suspendInstitution(string calldata offChainId)
        external
        onlyRole(SUPER_ADMIN_ROLE)
        whenNotPaused
    {
        bytes32 key = _requireInstitution(offChainId);
        Institution storage inst = _institutions[key];
        inst.status = InstitutionStatus.SUSPENDED;

        // Revoke institution role from admin wallet
        if (hasRole(INSTITUTION_ROLE, inst.adminWallet)) {
            _revokeRole(INSTITUTION_ROLE, inst.adminWallet);
        }

        emit InstitutionSuspended(key, inst.name);
    }

    /**
     * @notice Reactivate a suspended institution.
     */
    function reactivateInstitution(string calldata offChainId)
        external
        onlyRole(SUPER_ADMIN_ROLE)
        whenNotPaused
    {
        bytes32 key = _requireInstitution(offChainId);
        Institution storage inst = _institutions[key];
        inst.status = InstitutionStatus.APPROVED;
        emit InstitutionReactivated(key, inst.name);
    }

    /**
     * @notice Authorize a wallet address to issue certificates on behalf of an institution.
     * @param offChainId Institution identifier.
     * @param issuerWallet Wallet to be granted ISSUER_ROLE.
     */
    function authorizeIssuer(string calldata offChainId, address issuerWallet)
        external
        onlyRole(SUPER_ADMIN_ROLE)
        whenNotPaused
    {
        if (issuerWallet == address(0)) revert InvalidAddress();
        bytes32 key = _requireInstitution(offChainId);
        Institution storage inst = _institutions[key];

        if (inst.status != InstitutionStatus.APPROVED) {
            revert InstitutionNotApproved(key);
        }

        _grantRole(ISSUER_ROLE, issuerWallet);
        _issuerToInstitution[issuerWallet] = key;

        emit IssuerAuthorized(key, issuerWallet);
    }

    /**
     * @notice Revoke an issuer wallet's authorization.
     */
    function revokeIssuer(address issuerWallet)
        external
        onlyRole(SUPER_ADMIN_ROLE)
        whenNotPaused
    {
        if (issuerWallet == address(0)) revert InvalidAddress();
        bytes32 institutionKey = _issuerToInstitution[issuerWallet];

        _revokeRole(ISSUER_ROLE, issuerWallet);
        delete _issuerToInstitution[issuerWallet];

        emit IssuerRevoked(issuerWallet, institutionKey);
    }

    // ─── Certificate Management ───────────────────────────────────────

    /**
     * @notice Issue a certificate by recording its hash on-chain.
     * @param certId     Human-readable certificate ID (e.g., "CERT-MIT-2024-V7K9XQ").
     * @param certHash   SHA-256 hash of the PDF as bytes32.
     * @param institutionId Off-chain institution UUID.
     *
     * Requirements:
     * - Caller must have ISSUER_ROLE
     * - certId must not already exist
     * - certHash must not be zero
     * - Associated institution must be APPROVED
     */
    function issueCertificate(
        string calldata certId,
        bytes32 certHash,
        string calldata institutionId
    ) external onlyRole(ISSUER_ROLE) whenNotPaused {
        if (bytes(certId).length == 0) revert EmptyString("certId");
        if (certHash == bytes32(0)) revert InvalidHash();
        if (_certificateExists[certId]) revert CertificateAlreadyExists(certId);

        // Verify the calling issuer's institution is APPROVED and matches institutionId
        bytes32 instKey = _issuerToInstitution[msg.sender];
        if (instKey == bytes32(0)) revert NotAuthorized("Issuer not mapped to any institution");
        if (instKey != keccak256(abi.encodePacked(institutionId))) {
            revert NotAuthorized("Issuer does not belong to target institution");
        }

        Institution storage inst = _institutions[instKey];
        if (inst.status != InstitutionStatus.APPROVED) {
            revert InstitutionNotApproved(instKey);
        }

        _certificates[certId] = Certificate({
            institutionId: institutionId,
            certHash: certHash,
            issuedBy: msg.sender,
            issuedAt: block.timestamp,
            status: CertificateStatus.ACTIVE,
            revocationReason: ""
        });
        _certificateExists[certId] = true;

        emit CertificateIssued(certId, certHash, msg.sender, institutionId, block.timestamp);
    }

    /**
     * @notice Revoke an issued certificate.
     * @param certId Certificate to revoke.
     * @param reason Human-readable revocation reason.
     *
     * Requirements:
     * - Caller must have ISSUER_ROLE
     * - Certificate must exist and be ACTIVE
     */
    function revokeCertificate(string calldata certId, string calldata reason)
        external
        onlyRole(ISSUER_ROLE)
        whenNotPaused
    {
        if (!_certificateExists[certId]) revert CertificateNotFound(certId);
        Certificate storage cert = _certificates[certId];
        if (cert.status == CertificateStatus.REVOKED) revert CertificateAlreadyRevoked(certId);

        bytes32 instKey = _issuerToInstitution[msg.sender];
        if (instKey != keccak256(abi.encodePacked(cert.institutionId))) {
            revert NotAuthorized("Issuer cannot revoke another institution's certificate");
        }

        cert.status = CertificateStatus.REVOKED;
        cert.revocationReason = reason;

        emit CertificateRevoked(certId, msg.sender, reason, block.timestamp);
    }

    // ─── View Functions ───────────────────────────────────────────────

    /**
     * @notice Retrieve full certificate record.
     * @return institutionId Off-chain institution UUID.
     * @return certHash SHA-256 hash of the PDF.
     * @return issuedBy Issuer wallet address.
     * @return issuedAt Unix timestamp.
     * @return status 0=ACTIVE, 1=REVOKED.
     * @return revocationReason Empty string if not revoked.
     */
    function getCertificate(string calldata certId)
        external
        view
        returns (
            string memory institutionId,
            bytes32 certHash,
            address issuedBy,
            uint256 issuedAt,
            uint8 status,
            string memory revocationReason
        )
    {
        if (!_certificateExists[certId]) revert CertificateNotFound(certId);
        Certificate storage cert = _certificates[certId];
        return (
            cert.institutionId,
            cert.certHash,
            cert.issuedBy,
            cert.issuedAt,
            uint8(cert.status),
            cert.revocationReason
        );
    }

    /**
     * @notice Verify a certificate hash. The primary verification function.
     * @param certId Certificate ID to check.
     * @param hashToVerify SHA-256 hash to compare against stored hash.
     * @return true if cert exists, is ACTIVE, and hashToVerify matches stored hash.
     */
    function verifyCertificate(string calldata certId, bytes32 hashToVerify)
        external
        view
        returns (bool)
    {
        if (!_certificateExists[certId]) return false;
        Certificate storage cert = _certificates[certId];
        return cert.status == CertificateStatus.ACTIVE && cert.certHash == hashToVerify;
    }

    /**
     * @notice Check if a certificate exists and is ACTIVE.
     */
    function isCertificateActive(string calldata certId) external view returns (bool) {
        if (!_certificateExists[certId]) return false;
        return _certificates[certId].status == CertificateStatus.ACTIVE;
    }

    /**
     * @notice Get institution status by off-chain ID.
     * @return 0=PENDING, 1=APPROVED, 2=SUSPENDED
     */
    function getInstitutionStatus(string calldata offChainId)
        external
        view
        returns (uint8)
    {
        bytes32 key = keccak256(abi.encodePacked(offChainId));
        if (!_institutionExists[key]) revert InstitutionNotFound(key);
        return uint8(_institutions[key].status);
    }

    /**
     * @notice Check if an address has ISSUER_ROLE.
     */
    function isAuthorizedIssuer(address wallet) external view returns (bool) {
        return hasRole(ISSUER_ROLE, wallet);
    }

    // ─── Emergency Controls ───────────────────────────────────────────

    /// Pause all state-changing operations (emergency use only).
    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    /// Unpause the contract.
    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }

    // ─── Internal Helpers ─────────────────────────────────────────────

    function _requireInstitution(string calldata offChainId)
        internal
        view
        returns (bytes32 key)
    {
        key = keccak256(abi.encodePacked(offChainId));
        if (!_institutionExists[key]) revert InstitutionNotFound(key);
    }
}

