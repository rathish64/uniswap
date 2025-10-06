import express from 'express';
import { getAddressDecimal, getaddressForChain, getaddressBatch, clearCache } from '../views/address.js';
import { chain } from '../utils/const.js';

const router = express.Router();

// Helper function to get chain ID from chain name
function getChainId(chainName) {
  const chainIds = {
    'mainnet': 1,
    'sepolia': 11155111,
    'ethereum': 1,
    'eth': 1
  };
  return chainIds[chainName.toLowerCase()] || 1;
}

// GET /api/address/symbol/:symbol - Get address and decimals for a specific token symbol
router.get('/symbol/:symbol', async (req, res) => {
  try {
    const { symbol } = req.params;
    
    if (!symbol) {
      return res.status(400).json({
        success: false,
        error: 'Token symbol is required'
      });
    }
    
    const result = await getAddressDecimal(symbol.toUpperCase());
    
    if (!result) {
      return res.status(404).json({
        success: false,
        error: `Token symbol '${symbol}' not found in Uniswap token list`
      });
    }
    
    const [address, decimals] = result;
    
    res.json({
      success: true,
      data: {
        symbol: symbol.toUpperCase(),
        address,
        decimals,
        source: 'uniswap_token_list'
      }
    });
    
  } catch (error) {
    console.error('Error getting token address:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// GET /api/address/symbols - Get addresses for multiple symbols (query parameter)
router.get('/symbols', async (req, res) => {
  try {
    const { symbols, chainId } = req.query;
    
    if (!symbols) {
      return res.status(400).json({
        success: false,
        error: 'symbols parameter is required (comma-separated list)'
      });
    }
    
    const symbolArray = symbols.split(',').map(s => s.trim().toUpperCase());
    const targetChainId = chainId ? parseInt(chainId) : getChainId(chain);
    
    const addresses = await getaddressForChain(symbolArray, targetChainId);
    
    // Format response with additional info
    const results = symbolArray.map(symbol => {
      const address = addresses[symbol];
      return {
        symbol,
        address: address || null,
        found: !!address,
        chainId: targetChainId
      };
    });
    
    const foundCount = results.filter(r => r.found).length;
    
    res.json({
      success: true,
      data: {
        chainId: targetChainId,
        requestedSymbols: symbolArray,
        totalRequested: symbolArray.length,
        totalFound: foundCount,
        results,
        addresses // Legacy format for backward compatibility
      }
    });
    
  } catch (error) {
    console.error('Error getting token addresses:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// POST /api/address/symbols - Get addresses for multiple symbols (request body)
router.post('/symbols', async (req, res) => {
  try {
    const { symbols, chainId } = req.body;
    
    if (!symbols || !Array.isArray(symbols)) {
      return res.status(400).json({
        success: false,
        error: 'symbols must be an array of token symbols'
      });
    }
    
    const symbolArray = symbols.map(s => s.toString().trim().toUpperCase());
    const targetChainId = chainId || getChainId(chain);
    
    const addresses = await getaddressForChain(symbolArray, targetChainId);
    
    // Format response with additional info
    const results = symbolArray.map(symbol => {
      const address = addresses[symbol];
      return {
        symbol,
        address: address || null,
        found: !!address,
        chainId: targetChainId
      };
    });
    
    const foundCount = results.filter(r => r.found).length;
    
    res.json({
      success: true,
      data: {
        chainId: targetChainId,
        requestedSymbols: symbolArray,
        totalRequested: symbolArray.length,
        totalFound: foundCount,
        results,
        addresses // Legacy format for backward compatibility
      }
    });
    
  } catch (error) {
    console.error('Error getting token addresses:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// POST /api/address/batch - Get addresses for multiple symbol arrays (batch processing)
router.post('/batch', async (req, res) => {
  try {
    const { symbolArrays, chainId } = req.body;
    
    if (!symbolArrays || !Array.isArray(symbolArrays)) {
      return res.status(400).json({
        success: false,
        error: 'symbolArrays must be an array of symbol arrays'
      });
    }
    
    // Validate that each item in symbolArrays is an array
    for (let i = 0; i < symbolArrays.length; i++) {
      if (!Array.isArray(symbolArrays[i])) {
        return res.status(400).json({
          success: false,
          error: `symbolArrays[${i}] must be an array of symbols`
        });
      }
    }
    
    const targetChainId = chainId || getChainId(chain);
    
    // Process each symbol array for the specified chain
    const batchResults = await Promise.all(
      symbolArrays.map(async (symbols, index) => {
        try {
          const symbolArray = symbols.map(s => s.toString().trim().toUpperCase());
          const addresses = await getaddressForChain(symbolArray, targetChainId);
          
          const results = symbolArray.map(symbol => ({
            symbol,
            address: addresses[symbol] || null,
            found: !!addresses[symbol]
          }));
          
          return {
            batchIndex: index,
            requestedSymbols: symbolArray,
            totalRequested: symbolArray.length,
            totalFound: results.filter(r => r.found).length,
            results,
            addresses
          };
        } catch (error) {
          return {
            batchIndex: index,
            error: error.message,
            requestedSymbols: symbols
          };
        }
      })
    );
    
    const totalRequested = batchResults.reduce((sum, batch) => sum + (batch.totalRequested || 0), 0);
    const totalFound = batchResults.reduce((sum, batch) => sum + (batch.totalFound || 0), 0);
    const errorCount = batchResults.filter(batch => batch.error).length;
    
    res.json({
      success: true,
      data: {
        chainId: targetChainId,
        totalBatches: symbolArrays.length,
        totalRequested,
        totalFound,
        errorCount,
        batches: batchResults
      }
    });
    
  } catch (error) {
    console.error('Error processing batch request:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// GET /api/address/chains - Get supported chain IDs
router.get('/chains', (req, res) => {
  try {
    const supportedChains = [
      { chainId: 1, name: 'Ethereum Mainnet', shortName: 'mainnet' },
      { chainId: 11155111, name: 'Sepolia Testnet', shortName: 'sepolia' },
      { chainId: 137, name: 'Polygon', shortName: 'polygon' },
      { chainId: 42161, name: 'Arbitrum One', shortName: 'arbitrum' },
      { chainId: 10, name: 'Optimism', shortName: 'optimism' }
    ];
    
    res.json({
      success: true,
      data: {
        currentChain: chain,
        currentChainId: getChainId(chain),
        supportedChains
      }
    });
  } catch (error) {
    console.error('Error getting supported chains:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// DELETE /api/address/cache - Clear token cache
router.delete('/cache', (req, res) => {
  try {
    clearCache();
    
    res.json({
      success: true,
      message: 'Token address cache cleared successfully',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error clearing cache:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// GET /api/address/cache/status - Get cache status
router.get('/cache/status', (req, res) => {
  try {
    // Note: We can't directly access cache variables from address.js module
    // This is a placeholder that could be enhanced by exposing cache status
    res.json({
      success: true,
      data: {
        message: 'Cache status endpoint - cache variables are private to address.js module',
        cacheDuration: '5 minutes',
        recommendation: 'Use DELETE /api/address/cache to clear cache if needed'
      }
    });
  } catch (error) {
    console.error('Error getting cache status:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;