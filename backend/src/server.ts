import "dotenv/config";

import { enrichmentRouter } from "./routes/enrichment.routes.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";

import { jrsService } from "./services/jrs.service.js";

import productsRoutes from "./routes/products.routes.js";
import catalogRoutes from "./routes/catalog.routes.js";
import { customersRouter } from "./routes/customers.routes.js";
import { createRateLimiter } from "./middleware/rate-limit.js";

const app = express();

const port = Number(process.env.PORT || 3001);
const host = process.env.HOST || "127.0.0.1";

// ==========================================
// CONFIGURACOES DE SEGURANCA
// ==========================================

app.disable("x-powered-by");

// Behind Render (Cloudflare + load balancer) the socket address is a proxy, so
// without "trust proxy" every client shares one IP and one rate-limit bucket.
// TRUST_PROXY = number of proxy hops in front of the app (or "false").
function trustProxySetting(): number | false {
    const raw = process.env.TRUST_PROXY?.trim().toLowerCase();
    if (raw === "false" || raw === "0") return false;
    const hops = Number(raw);
    if (raw && Number.isInteger(hops) && hops > 0) return hops;
    return process.env.RENDER ? 3 : false;
}

const trustProxy = trustProxySetting();
app.set("trust proxy", trustProxy);
let proxyHopsLogged = false;
app.use((req, _res, next) => {
    if (!proxyHopsLogged) {
        proxyHopsLogged = true;
        const forwarded = req.get("X-Forwarded-For");
        const entries = forwarded ? forwarded.split(",").filter(item => item.trim()).length : 0;
        // Only the count is logged, never addresses. TRUST_PROXY should equal it.
        console.info(`[FLORA] Proxy: X-Forwarded-For com ${entries} endereco(s); trust proxy = ${trustProxy}.`);
    }
    next();
});

app.use(helmet());

const allowedOrigins = (
    process.env.CORS_ORIGINS || ""
)
    .split(",")
    .map(origin => origin.trim())
    .filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {

        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(null, false);
    },

    methods: ["GET", "POST", "DELETE", "OPTIONS"],

    allowedHeaders: [
        "Content-Type",
        "Authorization"
    ]
}));

app.use(express.json({
    limit: "100kb"
}));

// ==========================================
// HEALTH CHECK
// ==========================================

app.get("/health", (_req, res) => {

    res.json({
        success: true,
        service: "Flora Backend",
        status: "online",
        productSource: "JRS",
        timestamp: new Date().toISOString()
    });

});

// ==========================================
// ROTAS OFICIAIS DO FLORA
// ==========================================

// Limits per client IP and per minute. A store's totens can share one public IP.
app.use("/api/products", createRateLimiter({ windowMs: 60_000, max: 300 }), productsRoutes);

app.use("/api/enrichment", createRateLimiter({ windowMs: 60_000, max: 60 }), enrichmentRouter);

app.use("/api/customers", createRateLimiter({ windowMs: 60_000, max: 120 }), customersRouter);
app.post("/api/club/registrations", (_req, res) => {
    res.status(410).json({ success: false, message: "Atualize o aplicativo Flora." });
});

app.use("/api", createRateLimiter({ windowMs: 60_000, max: 30 }), catalogRoutes);

// ==========================================
// DIAGNOSTICO JRS - AMBIENTE LOCAL
// ==========================================

if (
    process.env.NODE_ENV === "development" &&
    host === "127.0.0.1"
) {

    app.get("/api/jrs/test", async (_req, res) => {

        const tests = [
            {
                name: "Autenticacao",
                execute: async () => {
                    await jrsService.authenticate();

                    return {
                        authenticated: true
                    };
                }
            },
            {
                name: "Grupos",
                execute: () =>
                    jrsService.getGroups()
            },
            {
                name: "Familias",
                execute: () =>
                    jrsService.getFamilies()
            },
            {
                name: "Produto por ID",
                execute: () =>
                    jrsService.getProductById("1")
            },
            {
                name: "Produto por referencia",
                execute: () =>
                    jrsService.getProductByReference(
                        "00035451"
                    )
            },
            {
                name: "Produto por codigo",
                execute: () =>
                    jrsService.getProductByCode(
                        "0001.0001"
                    )
            },
            {
                name: "Produto por codigo de barras",
                execute: () =>
                    jrsService.getProductByBarcode(
                        "2000354515395"
                    )
            },
            {
                name: "Listagem geral de produtos",
                execute: () =>
                    jrsService.getProducts()
            }
        ];

        const results = [];

        for (const test of tests) {

            const start = Date.now();

            try {

                const data = await test.execute();

                if (
                    !data ||
                    data.success === false ||
                    data.found === false
                ) {
                    throw new Error(
                        "Resposta invalida da JRS."
                    );
                }

                results.push({
                    test: test.name,
                    success: true,
                    count: data?.count,
                    productId: data?.id,
                    description: data?.description,
                    authenticated: data?.authenticated,
                    durationMs: Date.now() - start
                });

            } catch (error: any) {

                results.push({
                    test: test.name,
                    success: false,
                    error: error.message,
                    statusCode: error.statusCode,
                    traceId: error.traceId,
                    durationMs: Date.now() - start
                });

            }

            await new Promise(resolve =>
                setTimeout(
                    resolve,
                    Number(
                        process.env
                            .JRS_REQUEST_INTERVAL_MS || 500
                    )
                )
            );
        }

        res.json({
            success: results.every(
                result => result.success
            ),

            total: results.length,

            passed: results.filter(
                result => result.success
            ).length,

            failed: results.filter(
                result => !result.success
            ).length,

            results
        });

    });

}

// ==========================================
// ROTA NAO ENCONTRADA
// ==========================================

app.use((_req, res) => {

    res.status(404).json({
        success: false,
        message: "Endpoint nao encontrado."
    });

});

// ==========================================
// INICIALIZACAO
// ==========================================

app.listen(port, host, () => {

    console.log("==========================================");
    console.log("[FLORA] Backend iniciado com sucesso.");
    console.log(`[FLORA] Servidor: http://${host}:${port}`);
    console.log("[FLORA] Fonte oficial de produtos: JRS");
    console.log("==========================================");

});