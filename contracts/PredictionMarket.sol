// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title PredictionMarket
 * @notice Create markets on anything, AI resolves them
 * @dev Anyone can create markets, only oracle can resolve
 */
contract PredictionMarket is Ownable, ReentrancyGuard {
    
    uint256 public constant FEE_BPS = 200; // 2% fee
    uint256 public constant BPS = 10000;
    
    struct Market {
        string question;
        string[] outcomes;
        uint256 endTime;
        uint256 resolutionTime;
        bool resolved;
        uint256 winningOutcome;
        uint256 totalPool;
        address creator;
        mapping(uint256 => uint256) outcomePools; // outcome index => total bet
        mapping(address => mapping(uint256 => uint256)) bets; // user => outcome => amount
    }
    
    uint256 public marketCount;
    mapping(uint256 => Market) public markets;
    
    address public oracle; // AI resolver
    uint256 public collectedFees;
    
    event MarketCreated(uint256 indexed marketId, string question, string[] outcomes, uint256 endTime, address creator);
    event BetPlaced(uint256 indexed marketId, address indexed user, uint256 outcome, uint256 amount);
    event MarketResolved(uint256 indexed marketId, uint256 winningOutcome);
    event Claimed(uint256 indexed marketId, address indexed user, uint256 amount);
    
    constructor(address _oracle) Ownable(msg.sender) {
        oracle = _oracle;
    }
    
    modifier onlyOracle() {
        require(msg.sender == oracle || msg.sender == owner(), "Not oracle");
        _;
    }
    
    /**
     * @notice Create a new prediction market
     * @param _question The question being predicted
     * @param _outcomes Array of possible outcomes (e.g., ["Yes", "No"])
     * @param _endTime Unix timestamp when betting closes
     */
    function createMarket(
        string memory _question,
        string[] memory _outcomes,
        uint256 _endTime
    ) external returns (uint256 marketId) {
        require(_outcomes.length >= 2, "Need at least 2 outcomes");
        require(_outcomes.length <= 10, "Max 10 outcomes");
        require(_endTime > block.timestamp, "End time must be future");
        
        marketId = marketCount++;
        Market storage m = markets[marketId];
        m.question = _question;
        m.endTime = _endTime;
        m.creator = msg.sender;
        
        // Copy outcomes one by one
        for (uint i = 0; i < _outcomes.length; i++) {
            m.outcomes.push(_outcomes[i]);
        }
        
        emit MarketCreated(marketId, _question, _outcomes, _endTime, msg.sender);
    }
    
    /**
     * @notice Place a bet on an outcome
     * @param _marketId The market to bet on
     * @param _outcome Index of the outcome (0-indexed)
     */
    function bet(uint256 _marketId, uint256 _outcome) external payable nonReentrant {
        Market storage m = markets[_marketId];
        require(block.timestamp < m.endTime, "Betting closed");
        require(!m.resolved, "Already resolved");
        require(_outcome < m.outcomes.length, "Invalid outcome");
        require(msg.value > 0, "Must bet something");
        
        m.bets[msg.sender][_outcome] += msg.value;
        m.outcomePools[_outcome] += msg.value;
        m.totalPool += msg.value;
        
        emit BetPlaced(_marketId, msg.sender, _outcome, msg.value);
    }
    
    /**
     * @notice Resolve a market (oracle only)
     * @param _marketId The market to resolve
     * @param _winningOutcome Index of the winning outcome
     */
    function resolve(uint256 _marketId, uint256 _winningOutcome) external onlyOracle {
        Market storage m = markets[_marketId];
        require(block.timestamp >= m.endTime, "Market not ended");
        require(!m.resolved, "Already resolved");
        require(_winningOutcome < m.outcomes.length, "Invalid outcome");
        
        m.resolved = true;
        m.winningOutcome = _winningOutcome;
        m.resolutionTime = block.timestamp;
        
        // Collect fee
        uint256 fee = (m.totalPool * FEE_BPS) / BPS;
        collectedFees += fee;
        
        emit MarketResolved(_marketId, _winningOutcome);
    }
    
    /**
     * @notice Claim winnings from a resolved market
     * @param _marketId The market to claim from
     */
    function claim(uint256 _marketId) external nonReentrant {
        Market storage m = markets[_marketId];
        require(m.resolved, "Not resolved");
        
        uint256 userBet = m.bets[msg.sender][m.winningOutcome];
        require(userBet > 0, "No winning bet");
        
        // Clear bet to prevent double claim
        m.bets[msg.sender][m.winningOutcome] = 0;
        
        // Calculate winnings: (userBet / winningPool) * (totalPool - fee)
        uint256 winningPool = m.outcomePools[m.winningOutcome];
        uint256 poolAfterFee = m.totalPool - (m.totalPool * FEE_BPS) / BPS;
        uint256 winnings = (userBet * poolAfterFee) / winningPool;
        
        (bool success, ) = msg.sender.call{value: winnings}("");
        require(success, "Transfer failed");
        
        emit Claimed(_marketId, msg.sender, winnings);
    }
    
    /**
     * @notice Withdraw collected fees (owner only)
     */
    function withdrawFees() external onlyOwner {
        uint256 fees = collectedFees;
        collectedFees = 0;
        (bool success, ) = owner().call{value: fees}("");
        require(success, "Transfer failed");
    }
    
    /**
     * @notice Update oracle address
     */
    function setOracle(address _oracle) external onlyOwner {
        oracle = _oracle;
    }
    
    // View functions
    
    function getMarketOutcomes(uint256 _marketId) external view returns (string[] memory) {
        return markets[_marketId].outcomes;
    }
    
    function getOutcomePool(uint256 _marketId, uint256 _outcome) external view returns (uint256) {
        return markets[_marketId].outcomePools[_outcome];
    }
    
    function getUserBet(uint256 _marketId, address _user, uint256 _outcome) external view returns (uint256) {
        return markets[_marketId].bets[_user][_outcome];
    }
    
    function getOdds(uint256 _marketId, uint256 _outcome) external view returns (uint256) {
        Market storage m = markets[_marketId];
        if (m.totalPool == 0) return 0;
        return (m.outcomePools[_outcome] * 10000) / m.totalPool; // Returns BPS
    }
}
