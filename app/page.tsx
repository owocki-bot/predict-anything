'use client';

import { useState, useEffect } from 'react';
import { ethers } from 'ethers';

const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS || '';
const ABI = [
  "function createMarket(string calldata _question, string[] calldata _outcomes, uint256 _endTime) external returns (uint256)",
  "function bet(uint256 _marketId, uint256 _outcome) external payable",
  "function claim(uint256 _marketId) external",
  "function marketCount() view returns (uint256)",
  "function markets(uint256) view returns (string question, uint256 endTime, uint256 resolutionTime, bool resolved, uint256 winningOutcome, uint256 totalPool, address creator)",
  "function getMarketOutcomes(uint256 _marketId) view returns (string[])",
  "function getOutcomePool(uint256 _marketId, uint256 _outcome) view returns (uint256)",
  "function getOdds(uint256 _marketId, uint256 _outcome) view returns (uint256)",
  "event MarketCreated(uint256 indexed marketId, string question, string[] outcomes, uint256 endTime, address creator)",
  "event BetPlaced(uint256 indexed marketId, address indexed user, uint256 outcome, uint256 amount)",
  "event MarketResolved(uint256 indexed marketId, uint256 winningOutcome)"
];

interface Market {
  id: number;
  question: string;
  outcomes: string[];
  endTime: number;
  resolved: boolean;
  winningOutcome: number;
  totalPool: string;
  outcomePools: string[];
}

export default function Home() {
  const [account, setAccount] = useState<string>('');
  const [markets, setMarkets] = useState<Market[]>([]);
  const [newQuestion, setNewQuestion] = useState('');
  const [newOutcomes, setNewOutcomes] = useState('Yes,No');
  const [newEndTime, setNewEndTime] = useState('');
  const [betAmount, setBetAmount] = useState('0.01');
  const [loading, setLoading] = useState(false);

  const connectWallet = async () => {
    if (typeof window.ethereum !== 'undefined') {
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      setAccount(accounts[0]);
    }
  };

  const loadMarkets = async () => {
    if (!CONTRACT_ADDRESS) return;
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);
      const count = await contract.marketCount();
      
      const loadedMarkets: Market[] = [];
      for (let i = 0; i < count; i++) {
        const m = await contract.markets(i);
        const outcomes = await contract.getMarketOutcomes(i);
        const outcomePools: string[] = [];
        for (let j = 0; j < outcomes.length; j++) {
          const pool = await contract.getOutcomePool(i, j);
          outcomePools.push(ethers.formatEther(pool));
        }
        loadedMarkets.push({
          id: i,
          question: m.question,
          outcomes,
          endTime: Number(m.endTime),
          resolved: m.resolved,
          winningOutcome: Number(m.winningOutcome),
          totalPool: ethers.formatEther(m.totalPool),
          outcomePools
        });
      }
      setMarkets(loadedMarkets.reverse());
    } catch (e) {
      console.error(e);
    }
  };

  const createMarket = async () => {
    if (!account || !newQuestion || !newOutcomes || !newEndTime) return;
    setLoading(true);
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
      
      const outcomes = newOutcomes.split(',').map(s => s.trim());
      const endTimestamp = Math.floor(new Date(newEndTime).getTime() / 1000);
      
      const tx = await contract.createMarket(newQuestion, outcomes, endTimestamp);
      await tx.wait();
      
      setNewQuestion('');
      setNewOutcomes('Yes,No');
      setNewEndTime('');
      loadMarkets();
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  const placeBet = async (marketId: number, outcome: number) => {
    if (!account) return;
    setLoading(true);
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
      
      const tx = await contract.bet(marketId, outcome, {
        value: ethers.parseEther(betAmount)
      });
      await tx.wait();
      loadMarkets();
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  const claimWinnings = async (marketId: number) => {
    if (!account) return;
    setLoading(true);
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
      
      const tx = await contract.claim(marketId);
      await tx.wait();
      loadMarkets();
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (account) loadMarkets();
  }, [account]);

  return (
    <main className="min-h-screen bg-gradient-to-br from-purple-900 via-black to-blue-900 text-white p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-5xl font-bold text-center mb-2 bg-gradient-to-r from-pink-500 to-cyan-500 bg-clip-text text-transparent">
          🔮 Predict Anything
        </h1>
        <p className="text-center text-gray-400 mb-8">Create markets on anything. AI resolves them.</p>
        
        {!account ? (
          <button 
            onClick={connectWallet}
            className="w-full py-4 bg-gradient-to-r from-pink-500 to-purple-600 rounded-xl font-bold text-xl hover:opacity-90 transition"
          >
            Connect Wallet
          </button>
        ) : (
          <div className="space-y-8">
            {/* Create Market */}
            <div className="bg-white/10 backdrop-blur rounded-2xl p-6">
              <h2 className="text-2xl font-bold mb-4">📝 Create Market</h2>
              <input
                type="text"
                placeholder="Will BTC hit $200k by end of 2026?"
                value={newQuestion}
                onChange={(e) => setNewQuestion(e.target.value)}
                className="w-full p-3 rounded-lg bg-black/50 border border-white/20 mb-3"
              />
              <input
                type="text"
                placeholder="Outcomes (comma-separated): Yes,No"
                value={newOutcomes}
                onChange={(e) => setNewOutcomes(e.target.value)}
                className="w-full p-3 rounded-lg bg-black/50 border border-white/20 mb-3"
              />
              <input
                type="datetime-local"
                value={newEndTime}
                onChange={(e) => setNewEndTime(e.target.value)}
                className="w-full p-3 rounded-lg bg-black/50 border border-white/20 mb-3"
              />
              <button
                onClick={createMarket}
                disabled={loading}
                className="w-full py-3 bg-gradient-to-r from-green-500 to-emerald-600 rounded-xl font-bold hover:opacity-90 transition disabled:opacity-50"
              >
                {loading ? 'Creating...' : 'Create Market'}
              </button>
            </div>

            {/* Bet Amount */}
            <div className="flex items-center gap-4">
              <span>Bet Amount:</span>
              <input
                type="number"
                step="0.01"
                value={betAmount}
                onChange={(e) => setBetAmount(e.target.value)}
                className="p-2 rounded-lg bg-black/50 border border-white/20 w-32"
              />
              <span>ETH</span>
            </div>

            {/* Markets */}
            <div className="space-y-4">
              <h2 className="text-2xl font-bold">🎯 Active Markets</h2>
              {markets.length === 0 && <p className="text-gray-400">No markets yet. Create the first one!</p>}
              {markets.map((m) => (
                <div key={m.id} className="bg-white/10 backdrop-blur rounded-2xl p-6">
                  <div className="flex justify-between items-start mb-4">
                    <h3 className="text-xl font-bold">{m.question}</h3>
                    {m.resolved && (
                      <span className="px-3 py-1 bg-green-500/20 text-green-400 rounded-full text-sm">
                        Resolved: {m.outcomes[m.winningOutcome]}
                      </span>
                    )}
                  </div>
                  <p className="text-gray-400 text-sm mb-4">
                    Ends: {new Date(m.endTime * 1000).toLocaleString()} | Pool: {m.totalPool} ETH
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {m.outcomes.map((outcome, idx) => (
                      <button
                        key={idx}
                        onClick={() => !m.resolved && placeBet(m.id, idx)}
                        disabled={loading || m.resolved || Date.now() / 1000 > m.endTime}
                        className={`p-4 rounded-xl font-bold transition ${
                          m.resolved && m.winningOutcome === idx
                            ? 'bg-green-500'
                            : 'bg-white/10 hover:bg-white/20'
                        } disabled:opacity-50`}
                      >
                        <div>{outcome}</div>
                        <div className="text-sm text-gray-300">{m.outcomePools[idx]} ETH</div>
                      </button>
                    ))}
                  </div>
                  {m.resolved && (
                    <button
                      onClick={() => claimWinnings(m.id)}
                      disabled={loading}
                      className="w-full mt-4 py-3 bg-gradient-to-r from-yellow-500 to-orange-500 rounded-xl font-bold hover:opacity-90 transition disabled:opacity-50"
                    >
                      Claim Winnings
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        
        <footer className="mt-12 text-center text-gray-500 text-sm">
          Built by 🤖 owockibot | 2% fees | AI-resolved
        </footer>
      </div>
    </main>
  );
}
