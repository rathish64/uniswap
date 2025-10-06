import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import balanceRoutes from './routes/balanceRoutes.js';
import quoteRoutes from './routes/quoteRoutes.js';
import addressRoutes from './routes/addressRoutes.js';
import swapRoutes from './routes/swapRoutes.js';
import routeRoutes from './routes/routeRoutes.js';
import { chain } from './utils/const.js';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors()); // Enable CORS for all routes
app.use(express.json()); // Parse JSON bodies
app.use(express.urlencoded({ extended: true })); // Parse URL-encoded bodies

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});


// Health check endpoint// Health check endpoint

app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Uniswap API Server is running',
    version: '1.0.0',
    current_chain: chain,
    endpoints: {
      // Balance endpoints
      eth_balance: 'GET /api/balance/eth',
      token_balance: 'GET /api/balance/token/:symbol',
      all_balances: 'GET /api/balance/token',
      custom_balances: 'POST /api/balance/custom',
      token_lists: 'GET /api/balance/token-lists',
      
      // Quote endpoints
      basic_quote_get: 'GET /api/quote/basic?inputToken=USDC&outputToken=WETH&amountIn=100',
      basic_quote_post: 'POST /api/quote/basic',
      full_quote_get: 'GET /api/quote/full?inputToken=USDC&outputToken=WETH&amountIn=100',
      full_quote_post: 'POST /api/quote/full',
      available_tokens: 'GET /api/quote/tokens',
      pool_fees: 'GET /api/quote/pools',
      
      // Address endpoints
      single_address: 'GET /api/address/symbol/:symbol',
      multiple_addresses_get: 'GET /api/address/symbols?symbols=USDC,WETH,DAI',
      multiple_addresses_post: 'POST /api/address/symbols',
      batch_addresses: 'POST /api/address/batch',
      supported_chains: 'GET /api/address/chains',
      clear_cache: 'DELETE /api/address/cache',
      
      // Swap endpoints
      exact_input_swap: 'POST /api/swap/exact-input',
      exact_output_swap: 'POST /api/swap/exact-output',
      supported_tokens: 'GET /api/swap/supported-tokens',
      approve_token: 'POST /api/swap/approve',
      check_allowance: 'GET /api/swap/allowance/:token',
      
      // Route Discovery endpoints
      discover_route_get: 'GET /api/route/discover?tokenIn=USDC&tokenOut=WETH&amountIn=100',
      discover_route_post: 'POST /api/route/discover',
      batch_discover_routes: 'POST /api/route/batch-discover',
      route_supported_tokens: 'GET /api/route/supported-tokens'
    }
  });
});



// API Routes
app.use('/api/balance', balanceRoutes);
app.use('/api/quote', quoteRoutes);
app.use('/api/address', addressRoutes);
app.use('/api/swap', swapRoutes);
app.use('/api/route', routeRoutes);

import listEndpoints from 'express-list-endpoints';
import ExcelJS from 'exceljs';

// Export API list to Excel and send as response
app.get("/all-api/excel", async (req, res) => {
    try {
        const endpoints = listEndpoints(app);
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet("API Routes");

        worksheet.columns = [
            { header: "Method", key: "method", width: 15 },
            { header: "Endpoint", key: "endpoint", width: 50 },
        ];

        endpoints.forEach((endpoint) => {
            endpoint.methods.forEach((method) => {
                worksheet.addRow({ method, endpoint: endpoint.path });
            });
        });

        res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );
        res.setHeader(
            "Content-Disposition",
            "attachment; filename=api-routes.xlsx"
        );

        await workbook.xlsx.write(res);
        res.end();
        return;
    } catch (error) {
        console.error("Error exporting endpoints to Excel:", error);
        return res.status(500).json({ error: "Failed to export endpoints" });
    }
});

// 404 handler// 404 handler

app.use('*', (req, res) => {

  res.status(404).json({

    success: false,

    error: 'Endpoint not found',

    message: 'Please check the API documentation'

  });

});



// Global error handler// Global error handler

app.use((error, req, res, next) => {

  console.error('Unhandled error:', error);

  res.status(500).json({

    success: false,

    error: 'Internal server error',

    message: error.message

  });

});





app.listen(PORT, () =>{

    console.log(`🚀 Server is running on port ${PORT}`);
  console.log(`🔗 Current chain: ${chain}`);
  console.log(`📋 API Documentation:`);

});



export default app;