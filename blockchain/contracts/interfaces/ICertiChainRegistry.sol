// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title ICertiChainRegistry
 * @notice Interface for CertiChainRegistry smart contract operations.
 */
interface ICertiChainRegistry {
    function registerInstitution(
        string calldata offChainId,
        string calldata name,
        address adminWallet
    ) external;

    function approveInstitution(string calldata offChainId) external;

    function suspendInstitution(string calldata offChainId) external;

    function reactivateInstitution(string calldata offChainId) external;

    function authorizeIssuer(string calldata offChainId, address issuerWallet) external;

    function revokeIssuer(address issuerWallet) external;

    function issueCertificate(
        string calldata certId,
        bytes32 certHash,
        string calldata institutionId
    ) external;

    function revokeCertificate(string calldata certId, string calldata reason) external;

    function getCertificate(
        string calldata certId
    )
        external
        view
        returns (
            string memory institutionId,
            bytes32 certHash,
            address issuedBy,
            uint256 issuedAt,
            uint8 status,
            string memory revocationReason
        );

    function verifyCertificate(
        string calldata certId,
        bytes32 hashToVerify
    ) external view returns (bool);

    function isCertificateActive(string calldata certId) external view returns (bool);

    function getInstitutionStatus(string calldata offChainId) external view returns (uint8);

    function isAuthorizedIssuer(address wallet) external view returns (bool);
}

