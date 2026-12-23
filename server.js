
const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const bedrock = require("bedrock-protocol");

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 3000;

const MC_HOST = "CoolKidsSMP-9a20.aternos.me";
const MC_PORT = 19132;

let minecraft = null;
let minecraftStatus = "disconnected";

const players = new Map();

app.get("/", (req, res) => {
    res.json({
        name: "Minecraft Roblox Bridge",
        minecraft: minecraftStatus,
        robloxPlayers: players.size
    });
});

function connectMinecraft() {
    try {
        minecraftStatus = "connecting";

        minecraft = bedrock.createClient({
            host: MC_HOST,
            port: MC_PORT,
            username: "RobloxBridge",
            offline: true,
            version: false
        });

        minecraft.on("join", () => {
            minecraftStatus = "connected";
            console.log("Minecraft connected");
            broadcast({
                type: "minecraft_status",
                status: "connected"
            });
        });

        minecraft.on("spawn", () => {
            console.log("Minecraft spawned");
        });

        minecraft.on("disconnect", () => {
            minecraftStatus = "disconnected";
            console.log("Minecraft disconnected");
        });

        minecraft.on("error", (error) => {
            minecraftStatus = "error";
            console.log("Minecraft error:", error.message);
        });

    } catch (error) {
        minecraftStatus = "error";
        console.log(error.message);
    }
}

function broadcast(data) {
    const message = JSON.stringify(data);

    for (const ws of wss.clients) {
        if (ws.readyState === WebSocket.OPEN) {
            ws.send(message);
        }
    }
}

wss.on("connection", (ws) => {
    const id = Math.random().toString(36).slice(2);

    players.set(id, {
        connected: true
    });

    ws.send(JSON.stringify({
        type: "welcome",
        id,
        minecraft: minecraftStatus
    }));

    ws.on("message", (raw) => {
        try {
            const data = JSON.parse(raw.toString());

            if (data.type === "chat") {
                if (typeof data.message !== "string") return;

                const message = data.message.trim();

                if (!message || message.length > 150) return;

                broadcast({
                    type: "chat",
                    source: "roblox",
                    message
                });
            }

            if (data.type === "position") {
                const x = Number(data.x);
                const y = Number(data.y);
                const z = Number(data.z);

                if (![x, y, z].every(Number.isFinite)) return;

                players.set(id, {
                    connected: true,
                    x,
                    y,
                    z
                });

                broadcast({
                    type: "player_position",
                    id,
                    x,
                    y,
                    z
                });
            }

        } catch {
            ws.send(JSON.stringify({
                type: "error",
                message: "Invalid message"
            }));
        }
    });

    ws.on("close", () => {
        players.delete(id);

        broadcast({
            type: "player_left",
            id
        });
    });
});

server.listen(PORT, () => {
    console.log("Bridge running on port " + PORT);
    connectMinecraft();
});
