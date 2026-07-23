#!/usr/bin/env node
import { startServer } from "../auditors/server-factory.js";
startServer("talkback").catch(console.error);
