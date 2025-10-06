import express from 'express';
import { getTokenBalance, getEthBalance, getAllTokenBalances, TOKEN_LISTS, getTokenAddresses, getTokenBySymbol, chain } from '../views/balance.js';

const router = express.Router();

// Helper function to convert TOKEN_LISTS object to array
function getTokenListArray() {
  const tokenObj = TOKEN_LISTS[chain];
  return tokenObj ? Object.values(tokenObj) : [];
}

// GET /api/balance/eth - Get ETH balance
router.get('/eth', async (req, res) => {
  try {
    const balance = await getEthBalance();
    
    res.json({
      success: true,
      data: {
        chain,
        symbol: 'ETH',
        name: 'Ethereum',
        balance,
        decimals: 18
      }
    });
  } catch (error) {
    console.error('Error fetching ETH balance:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// GET /api/balance/token/:token? - Get specific token balance by symbol or all balances
router.get('/token/:token?', async (req, res) => {
  try {
    const { token } = req.params;
    
    if (token) {
      // Get specific token balance by symbol
      const tokenAddress = getTokenBySymbol(token);
      
      if (!tokenAddress) {
        return res.status(400).json({
          success: false,
          error: `Token symbol '${token}' not found. Check available tokens at /api/balance/token-lists`
        });
      }

      const tokenData = await getTokenBalance(tokenAddress);
      
      res.json({
        success: true,
        data: {
          chain,
          symbol: token.toUpperCase(),
          address: tokenAddress,
          ...tokenData
        }
      });
    } else {
      // Get all token balances
      const includeEth = req.query.includeEth !== 'false'; // Default true
      const tokenList = getTokenListArray();
      const balances = await getAllTokenBalances(tokenList, includeEth);
      
      res.json({
        success: true,
        data: {
          chain,
          totalTokens: balances.length,
          balances
        }
      });
    }
  } catch (error) {
    console.error('Error fetching token balance:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// POST /api/balance/custom - Get balances for custom token list
router.post('/custom', async (req, res) => {
  try {
    const { tokenAddresses, includeEth = true } = req.body;
    
    if (!Array.isArray(tokenAddresses)) {
      return res.status(400).json({
        success: false,
        error: 'tokenAddresses must be an array'
      });
    }

    // Validate token addresses
    const invalidAddresses = tokenAddresses.filter(addr => 
      !addr || addr.length !== 42 || !addr.startsWith('0x')
    );
    
    if (invalidAddresses.length > 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid token addresses found',
        invalidAddresses
      });
    }

    const balances = await getAllTokenBalances(tokenAddresses, includeEth);
    
    res.json({
      success: true,
      data: {
        chain,
        totalTokens: balances.length,
        balances
      }
    });
  } catch (error) {
    console.error('Error fetching custom balances:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// GET /api/balance/token-lists - Get available token lists
router.get('/token-lists', (req, res) => {
  try {
    res.json({
      success: true,
      data: {
        current_chain: chain,
        available_chains: Object.keys(TOKEN_LISTS),
        token_lists: TOKEN_LISTS,
        current_tokens: TOKEN_LISTS[chain]
      }
    });
  } catch (error) {
    console.error('Error fetching token lists:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;