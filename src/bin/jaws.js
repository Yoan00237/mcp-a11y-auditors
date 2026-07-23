#!/usr/bin/env node
import { startServer } from "../auditors/server-factory.js";
startServer("jaws").catch(console.error);
