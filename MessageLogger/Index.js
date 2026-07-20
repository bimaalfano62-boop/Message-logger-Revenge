// MessageLogger.js — Revenge Discord Plugin
import { findByProps } from "@revenge-mod/modules";
import { after } from "@revenge-mod/patcher";

const deletedMessages = new Map();
const editedMessages  = new Map();

let unpatch1, unpatch2, unpatch3;

export default {
    name: "MessageLogger",
    description: "Logs deleted and edited messages so you can still read them",
    authors: [{ name: "You" }],
    version: "1.0.0",

    start() {
        const MessageStore  = findByProps("getMessage", "getMessages");
        const Dispatcher    = findByProps("dispatch", "subscribe");

        // =========================
        // SIMPAN PESAN SEBELUM DIHAPUS
        // =========================
        unpatch1 = after("getMessage", MessageStore, (args, message) => {
            if (message && !deletedMessages.has(message.id)) {
                deletedMessages.set(message.id, {
                    content:   message.content,
                    author:    message.author?.username,
                    channelId: message.channel_id,
                    timestamp: message.timestamp,
                });
            }
            return message;
        });

        // =========================
        // DETEKSI PESAN DIHAPUS
        // =========================
        Dispatcher.subscribe("MESSAGE_DELETE", ({ id, channelId }) => {
            const saved = deletedMessages.get(id);
            if (!saved) return;

            const MessageActions = findByProps("sendMessage", "receiveMessage");
            if (!MessageActions) return;

            MessageActions.receiveMessage(channelId, {
                id:         `deleted_${id}_${Date.now()}`,
                channel_id: channelId,
                content:    `🗑️ **[Deleted]** ${saved.author}: ${saved.content}`,
                author: {
                    id:            "0",
                    username:      "MessageLogger",
                    discriminator: "0000",
                    avatar:        null,
                    bot:           true,
                },
                timestamp:  new Date().toISOString(),
                attachments: [],
                embeds:      [],
                mentions:    [],
                type:        0,
            });
        });

        // =========================
        // DETEKSI PESAN DIEDIT
        // =========================
        Dispatcher.subscribe("MESSAGE_UPDATE", ({ message }) => {
            if (!message?.id || !message?.content) return;

            const previous = deletedMessages.get(message.id);
            if (!previous || previous.content === message.content) return;

            const history = editedMessages.get(message.id) ?? [];
            history.push({
                content:   previous.content,
                timestamp: new Date().toISOString(),
            });
            editedMessages.set(message.id, history);

            const MessageActions = findByProps("sendMessage", "receiveMessage");
            if (!MessageActions) return;

            MessageActions.receiveMessage(message.channel_id, {
                id:         `edited_${message.id}_${Date.now()}`,
                channel_id: message.channel_id,
                content:    `✏️ **[Edited]** ${message.author?.username}\n**Before:** ${previous.content}\n**After:** ${message.content}`,
                author: {
                    id:            "0",
                    username:      "MessageLogger",
                    discriminator: "0000",
                    avatar:        null,
                    bot:           true,
                },
                timestamp:  new Date().toISOString(),
                attachments: [],
                embeds:      [],
                mentions:    [],
                type:        0,
            });

            // Update cache
            deletedMessages.set(message.id, {
                content:   message.content,
                author:    message.author?.username,
                channelId: message.channel_id,
                timestamp: message.timestamp,
            });
        });
    },

    stop() {
        const Dispatcher = findByProps("dispatch", "subscribe");
        Dispatcher.unsubscribe("MESSAGE_DELETE");
        Dispatcher.unsubscribe("MESSAGE_UPDATE");
        unpatch1?.();
        deletedMessages.clear();
        editedMessages.clear();
    },
};
