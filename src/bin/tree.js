#!/usr/bin/env node
import { startTreeServer } from "../auditors/tree-server.js";
startTreeServer().catch(console.error);
