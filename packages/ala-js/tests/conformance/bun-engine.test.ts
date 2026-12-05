// Runs the HTTP engine conformance suite against the native engine (spec 0003, AC-7).

import { bunEngine } from "../../src/http/index.ts";
import { httpEngineConformance } from "../../src/testing/index.ts";

httpEngineConformance("bunEngine", bunEngine);
