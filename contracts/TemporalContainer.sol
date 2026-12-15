// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title TemporalContainerRegistry
/// @notice On-chain registry for Dynamo temporal resonance containers on Base
/// @dev Each container captures a complete temporal resonance event: proposal,
///      solar snapshot, 7D resonance profile (physical + temporal + neural + numerological),
///      Trinitarium Moral Overlay, Phase 6 photon factor fields, and cryptographic proof of integrity.
///      Chain-linked via previousContainerHash for temporal manifold navigation.
///      Deployed on Base for low-cost, fast-finality iteration.
contract TemporalContainerRegistry {
    // ---------- scaling ----------
    uint256 public constant SCALE_1E18 = 1e18;
    uint256 public constant XRAY_SCALE = 1e9;
    uint256 public constant KP_SCALE = 1e2;
    uint256 public constant PHOTON_SCALE = 1e9; // for 4/9 and phase coherence

    // ---------- structs ----------

    struct SolarSnapshot {
        uint256 timestamp;
        string  activityLevel;   // "quiet" | "moderate" | "active" | "storm"
        uint256 xrayFlux;        // scaled by XRAY_SCALE
        uint256 kpIndex;         // scaled by KP_SCALE
        uint256 protonFlux;
        int256  magnetometer;    // nT, can be negative
        uint256 solarTdf;
    }

    struct ResonanceProfile {
        // 7D composite
        uint256 fullBox7DComposite;  // scaled by SCALE_1E18
        string  fullBox7DVerdict;    // "PASS" | "NEEDS_REVISION" | "REJECT"
        // Physical dimensions
        uint256 waveProximity;       // scaled by SCALE_1E18
        uint256 phaseAlignment;      // scaled by SCALE_1E18
        uint256 calibratedVortex;    // scaled by SCALE_1E18
        uint256 calibratedSync;      // scaled by SCALE_1E18
        // Neural dimensions
        uint256 neuralProximity;     // scaled by SCALE_1E18
        uint256 neuralVortex;        // scaled by SCALE_1E18
        // Numerological dimension
        uint256 gematriaResonance;   // scaled by SCALE_1E18
        // Legacy 4D/5D
        uint256 structuralResonance; // scaled by SCALE_1E18
        string  verdict;             // "PASS" | "NEEDS_REVISION" | "REJECT"
        uint256 confidence;          // scaled by SCALE_1E18
    }

    struct MoralOverlay {
        uint256 trinitariumMoralScore;       // scaled by SCALE_1E18
        uint256 virtueAlignment;             // scaled by SCALE_1E18
        uint256 moralSafety;                 // scaled by SCALE_1E18 (1 - harmPotential)
        uint256 intentAlignment;             // scaled by SCALE_1E18
        uint256 trinitariumGematriaFusion;   // scaled by SCALE_1E18
        string  moralNumerologicalTension;   // "Aligned" | "Mild" | "Significant" | "Critical"
    }

    /// @notice Phase 6 photon factor fields
    struct PhotonOverlay {
        bool    photonFactorApplied;
        uint256 dualBlackHoleTotal;   // scaled by PHOTON_SCALE
        uint256 phaseCoherence;       // scaled by SCALE_1E18
        int256  cti;                  // signed, clamped ±1e6 in off-chain calc
    }

    struct TemporalContainer {
        bytes32          containerId;
        uint256          timestamp;
        bytes32          proposalHash;
        SolarSnapshot    solarSnapshot;
        ResonanceProfile resonanceProfile;
        MoralOverlay     moralOverlay;
        PhotonOverlay    photonOverlay;          // Phase 6
        string           hammerReason;
        bytes32          previousContainerHash;  // chain link to previous vortex
        bytes32          containerHash;           // integrity hash
        string           source;                 // "human" | "agent" | "ambient"
        address          creator;
        uint256          blockNumber;
    }

    // ---------- state ----------

    mapping(bytes32 => TemporalContainer) private _containers;
    mapping(bytes32 => bool)               private _exists;

    bytes32[] private _allContainerIds;
    bytes32  public  latestContainerHash;

    uint256 public constant MAX_CONTAINERS = 10_000;

    // ---------- events ----------

    event ContainerStored(
        bytes32 indexed containerId,
        address indexed creator,
        uint256   timestamp,
        string    verdict,
        string    moralTension,
        string    source,
        bool      photonFactorApplied
    );

    event ContainerVerified(
        bytes32 indexed containerId,
        bool             valid
    );

    // ---------- errors ----------

    error ContainerAlreadyExists(bytes32 containerId);
    error ContainerNotFound(bytes32 containerId);
    error ContainerLimitReached(uint256 max);
    /// The caller-supplied digest is not sha256(abi.encode(payload, previousHash)).
    error ContainerHashMismatch(bytes32 expected, bytes32 provided);

    /// @notice Photon factor 4/9 scaled by 1e9. Math.round((4/9)*1e9) in JS is 444444444.
    uint256 public constant PHOTON_FACTOR_SCALED = 444444444;

    /// @notice Short code for sun-gematria-tdf-v1. Old containers stay on the v1 digest.
    uint16 public constant SCORE_SPEC_SUN_GEMATRIA = 2;

    /// @notice Fields sealed by the v2 digest. `proposalTdf` is the proposal TDF.
    /// The v1 slot `solarTdf` holds that same number and is not the solar reference.
    struct SolarProofV2 {
        bytes32 snapshotHash;
        uint256 solarReferenceTdf;
        uint256 spectralIndex;
        uint256 solarGematriaResonance;
        uint256 fusionSealed;
        uint16  scoreSpec;
        uint256 proposalTdf;
    }

    /// containerHash => that container's previousContainerHash.
    /// Populated for every container this bytecode stores. A container written by
    /// the previous bytecode lives on that deployment; its JSON digest is not a
    /// chained commitment and is checked off-chain by `legacyContainerHash`.
    mapping(bytes32 => bytes32) private _previousOfHash;
    mapping(bytes32 => SolarProofV2) private _proofV2;

    // ---------- write ----------

    /// @notice sha256(abi.encode(proposal, time, 7D score, gematria, moral, fusion,
    /// photon factor, previous hash)). The previous hash is inside the preimage,
    /// so editing any earlier record changes every digest from there to the tip.
    function computeContainerHash(
        bytes32 proposalHash,
        uint256 timestamp,
        uint256 resonance7D,
        uint256 gematria,
        uint256 moral,
        uint256 fusion,
        bytes32 previousContainerHash
    ) public pure returns (bytes32) {
        return sha256(abi.encode(
            proposalHash,
            timestamp,
            resonance7D,
            gematria,
            moral,
            fusion,
            PHOTON_FACTOR_SCALED,
            previousContainerHash
        ));
    }

    /// @notice v2 digest. Same eight words as v1, then the sealed sky proof.
    /// `scoreSpec` is padded to a 32-byte word. Old containers do not use this.
    function computeContainerHashV2(
        bytes32 proposalHash,
        uint256 timestamp,
        uint256 resonance7D,
        uint256 gematria,
        uint256 moral,
        uint256 fusion,
        bytes32 previousContainerHash,
        bytes32 snapshotHash,
        uint256 solarReferenceTdf,
        uint256 spectralIndex,
        uint256 solarGematriaResonance,
        uint256 fusionSealed,
        uint16 scoreSpec,
        uint256 proposalTdf
    ) public pure returns (bytes32) {
        if (scoreSpec != SCORE_SPEC_SUN_GEMATRIA) revert ContainerHashMismatch(bytes32(uint256(SCORE_SPEC_SUN_GEMATRIA)), bytes32(uint256(scoreSpec)));
        return sha256(abi.encode(
            proposalHash,
            timestamp,
            resonance7D,
            gematria,
            moral,
            fusion,
            PHOTON_FACTOR_SCALED,
            previousContainerHash,
            snapshotHash,
            solarReferenceTdf,
            spectralIndex,
            solarGematriaResonance,
            fusionSealed,
            uint256(scoreSpec),
            proposalTdf
        ));
    }

    function _storedDigest(TemporalContainer storage c) internal view returns (bytes32) {
        SolarProofV2 storage proof = _proofV2[c.containerId];
        if (proof.scoreSpec == SCORE_SPEC_SUN_GEMATRIA) {
            return computeContainerHashV2(
                c.proposalHash,
                c.timestamp,
                c.resonanceProfile.fullBox7DComposite,
                c.resonanceProfile.gematriaResonance,
                c.moralOverlay.trinitariumMoralScore,
                c.moralOverlay.trinitariumGematriaFusion,
                c.previousContainerHash,
                proof.snapshotHash,
                proof.solarReferenceTdf,
                proof.spectralIndex,
                proof.solarGematriaResonance,
                proof.fusionSealed,
                proof.scoreSpec,
                proof.proposalTdf
            );
        }
        return computeContainerHash(
            c.proposalHash,
            c.timestamp,
            c.resonanceProfile.fullBox7DComposite,
            c.resonanceProfile.gematriaResonance,
            c.moralOverlay.trinitariumMoralScore,
            c.moralOverlay.trinitariumGematriaFusion,
            c.previousContainerHash
        );
    }

    /// @notice Store a new temporal container, chain-linked to the previous one.
    /// `_containerHash` must be `computeContainerHash` of the payload with
    /// `previousContainerHash = latestContainerHash`.
    function storeContainer(
        bytes32           _containerId,
        uint256           _timestamp,
        bytes32           _proposalHash,
        SolarSnapshot calldata  _solarSnapshot,
        ResonanceProfile calldata _resonanceProfile,
        MoralOverlay calldata    _moralOverlay,
        PhotonOverlay calldata   _photonOverlay,
        string calldata           _hammerReason,
        bytes32                   _containerHash,
        string calldata           _source
    ) external {
        if (_exists[_containerId]) revert ContainerAlreadyExists(_containerId);
        if (_allContainerIds.length >= MAX_CONTAINERS) revert ContainerLimitReached(MAX_CONTAINERS);

        bytes32 previous = latestContainerHash;
        bytes32 recomputed = computeContainerHash(
            _proposalHash,
            _timestamp,
            _resonanceProfile.fullBox7DComposite,
            _resonanceProfile.gematriaResonance,
            _moralOverlay.trinitariumMoralScore,
            _moralOverlay.trinitariumGematriaFusion,
            previous
        );
        if (_containerHash != recomputed) revert ContainerHashMismatch(recomputed, _containerHash);

        _containers[_containerId] = TemporalContainer({
            containerId:            _containerId,
            timestamp:             _timestamp,
            proposalHash:           _proposalHash,
            solarSnapshot:         _solarSnapshot,
            resonanceProfile:      _resonanceProfile,
            moralOverlay:          _moralOverlay,
            photonOverlay:         _photonOverlay,
            hammerReason:          _hammerReason,
            previousContainerHash: previous,
            containerHash:         recomputed,
            source:                _source,
            creator:               msg.sender,
            blockNumber:           block.number
        });

        _exists[_containerId] = true;
        _allContainerIds.push(_containerId);
        _previousOfHash[recomputed] = previous;
        latestContainerHash = recomputed;

        emit ContainerStored(
            _containerId,
            msg.sender,
            _timestamp,
            _resonanceProfile.verdict,
            _moralOverlay.moralNumerologicalTension,
            _source,
            _photonOverlay.photonFactorApplied
        );
    }

    /// @notice Store a container sealed with the v2 digest. The v1 writer is unchanged.
    function storeContainerV2(
        bytes32           _containerId,
        uint256           _timestamp,
        bytes32           _proposalHash,
        SolarSnapshot calldata  _solarSnapshot,
        ResonanceProfile calldata _resonanceProfile,
        MoralOverlay calldata    _moralOverlay,
        PhotonOverlay calldata   _photonOverlay,
        string calldata           _hammerReason,
        bytes32                   _containerHash,
        string calldata           _source,
        SolarProofV2 calldata     _proof
    ) external {
        if (_exists[_containerId]) revert ContainerAlreadyExists(_containerId);
        if (_allContainerIds.length >= MAX_CONTAINERS) revert ContainerLimitReached(MAX_CONTAINERS);
        if (_proof.scoreSpec != SCORE_SPEC_SUN_GEMATRIA) revert ContainerHashMismatch(bytes32(uint256(SCORE_SPEC_SUN_GEMATRIA)), bytes32(uint256(_proof.scoreSpec)));

        bytes32 previous = latestContainerHash;
        bytes32 recomputed = computeContainerHashV2(
            _proposalHash,
            _timestamp,
            _resonanceProfile.fullBox7DComposite,
            _resonanceProfile.gematriaResonance,
            _moralOverlay.trinitariumMoralScore,
            _moralOverlay.trinitariumGematriaFusion,
            previous,
            _proof.snapshotHash,
            _proof.solarReferenceTdf,
            _proof.spectralIndex,
            _proof.solarGematriaResonance,
            _proof.fusionSealed,
            _proof.scoreSpec,
            _proof.proposalTdf
        );
        if (_containerHash != recomputed) revert ContainerHashMismatch(recomputed, _containerHash);

        _containers[_containerId] = TemporalContainer({
            containerId:            _containerId,
            timestamp:             _timestamp,
            proposalHash:           _proposalHash,
            solarSnapshot:         _solarSnapshot,
            resonanceProfile:      _resonanceProfile,
            moralOverlay:          _moralOverlay,
            photonOverlay:         _photonOverlay,
            hammerReason:          _hammerReason,
            previousContainerHash: previous,
            containerHash:         recomputed,
            source:                _source,
            creator:               msg.sender,
            blockNumber:           block.number
        });
        _proofV2[_containerId] = _proof;
        _exists[_containerId] = true;
        _allContainerIds.push(_containerId);
        _previousOfHash[recomputed] = previous;
        latestContainerHash = recomputed;

        emit ContainerStored(
            _containerId,
            msg.sender,
            _timestamp,
            _resonanceProfile.verdict,
            _moralOverlay.moralNumerologicalTension,
            _source,
            _photonOverlay.photonFactorApplied
        );
    }

    function getSolarProofV2(bytes32 _containerId) external view returns (SolarProofV2 memory) {
        if (!_exists[_containerId]) revert ContainerNotFound(_containerId);
        return _proofV2[_containerId];
    }

    // ---------- read ----------

    /// @notice Get a full container by ID
    function getContainer(bytes32 _containerId)
        external
        view
        returns (TemporalContainer memory)
    {
        if (!_exists[_containerId]) revert ContainerNotFound(_containerId);
        return _containers[_containerId];
    }

    /// @notice Get the previous container in the chain
    function getPreviousContainer(bytes32 _containerId)
        external
        view
        returns (bytes32)
    {
        if (!_exists[_containerId]) revert ContainerNotFound(_containerId);
        return _containers[_containerId].previousContainerHash;
    }

    /// @notice Recompute the chained digest from the stored payload and compare
    /// it to `_expectedHash`. The stored `containerHash` is not the authority:
    /// a matching stored value still fails if it is not the digest of the payload.
    function verifyContainer(bytes32 _containerId, bytes32 _expectedHash)
        external
        returns (bool)
    {
        if (!_exists[_containerId]) revert ContainerNotFound(_containerId);
        bool valid = _storedDigest(_containers[_containerId]) == _expectedHash;
        emit ContainerVerified(_containerId, valid);
        return valid;
    }

    /// @notice Total containers stored
    function containerCount() external view returns (uint256) {
        return _allContainerIds.length;
    }

    /// @notice Paginated list of all container IDs
    function listContainers(uint256 _offset, uint256 _limit)
        external
        view
        returns (bytes32[] memory ids, uint256 total)
    {
        total = _allContainerIds.length;
        if (_offset >= total) return (new bytes32[](0), total);

        uint256 end = _offset + _limit;
        if (end > total) end = total;

        ids = new bytes32[](end - _offset);
        for (uint256 i = _offset; i < end; i++) {
            ids[i - _offset] = _allContainerIds[i];
        }
    }

    /// @notice Check if a container exists
    function containerExists(bytes32 _containerId) external view returns (bool) {
        return _exists[_containerId];
    }

    /// @notice Traverse the chain: get N ancestors of a container
    function getAncestors(bytes32 _containerId, uint256 _count)
        external
        view
        returns (bytes32[] memory ancestors)
    {
        if (!_exists[_containerId]) revert ContainerNotFound(_containerId);

        ancestors = new bytes32[](_count);
        bytes32 current = _containers[_containerId].previousContainerHash;

        for (uint256 i = 0; i < _count; i++) {
            ancestors[i] = current;
            if (current == bytes32(0)) break;
            current = _previousOfHash[current];
        }
    }
}
