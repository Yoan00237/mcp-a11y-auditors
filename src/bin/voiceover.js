#!/usr/bin/env node
import { startServer } from "../auditors/server-factory.js";
startServer("voiceover").catch(console.error);
