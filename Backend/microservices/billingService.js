import invoiceRoutes from "../routes/invoiceRoutes.js";
import { createServiceApp } from "./createServiceApp.js";

const app = createServiceApp({
  serviceName: "billing-service",
  defaultPort: process.env.BILLING_SERVICE_PORT || 5002,
  mountRoutes: (server) => {
    server.use("/api/invoices", invoiceRoutes);
  },
});

export default app;
