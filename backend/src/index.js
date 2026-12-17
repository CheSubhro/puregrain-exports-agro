import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config({
    path: "./.env",
});

const port = Number(process.env.PORT) || 8000;
let server;

const shutdown = async (signal) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);

    if (server) {
        await new Promise((resolve) => {
            server.close(resolve);
        });
    }

    await mongoose.connection.close();
    console.log("MongoDB connection closed.");
    process.exit(0);
};

const startServer = async () => {
    try {
        const [{ default: connectDB }, { app }] = await Promise.all([
            import("./db/index.js"),
            import("./app.js"),
        ]);

        await connectDB();

        app.on("error", (error) => {
            console.error("Express app error:", error);
        });

        server = app.listen(port, () => {
            console.log(`Server is running at port : ${port}`);
        });

        process.on("SIGINT", () => shutdown("SIGINT"));
        process.on("SIGTERM", () => shutdown("SIGTERM"));
    } catch (error) {
        console.error("Failed to start server:", error);
        process.exit(1);
    }
};

startServer();
