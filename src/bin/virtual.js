#!/usr/bin/env node
import { startServer } from "../auditors/server-factory.js";
startServer("virtual").catch(console.error);
