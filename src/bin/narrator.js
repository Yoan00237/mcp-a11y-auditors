#!/usr/bin/env node
import { startServer } from "../auditors/server-factory.js";
startServer("narrator").catch(console.error);
