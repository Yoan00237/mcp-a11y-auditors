#!/usr/bin/env node
import { startServer } from "../auditors/server-factory.js";
startServer("nvda").catch(console.error);
