import * as Crypto from "expo-crypto";
import { configureIdFactory } from "@routine/core";
configureIdFactory(() => Crypto.randomUUID());
