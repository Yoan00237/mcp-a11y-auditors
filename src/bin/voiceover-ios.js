#!/usr/bin/env node
import { startServer } from "../auditors/server-factory.js";
startServer("voiceover-ios").catch(console.error);
