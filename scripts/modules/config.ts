/**
 * Configuration loading and validation for whitelabel build system
 */

import * as fs from "fs";
import { WhitelabelConfig } from "./types";
import { log, error } from "./logger";
import schema from "../../whitelabel-config.schema.json";

/**
 * Validates that a configuration object meets all requirements
 */
export function validateConfig(
  config: any
): asserts config is WhitelabelConfig {
  if (!config || typeof config !== "object") {
    error("Config must be a valid JSON object");
  }

  if (typeof config.chainId !== "number" || config.chainId < 1) {
    error("chainId must be a positive number");
  }

  if (
    typeof config.chainName !== "string" ||
    config.chainName.trim().length === 0
  ) {
    error("chainName must be a non-empty string");
  }

  if (!config.addresses || typeof config.addresses !== "object") {
    error("addresses must be an object");
  }

  // Access required addresses from the schema definitions
  const requiredAddresses = (schema as any).definitions.addresses.required;

  for (const addr of requiredAddresses) {
    if (!config.addresses[addr]) {
      error(`addresses.${addr} is required`);
    }
  }

  // Validate Ethereum addresses
  const addressPattern = /^0x[a-fA-F0-9]{40}$/;

  const validateAddress = (key: string, value: any) => {
    if (typeof value === "string") {
      if (!addressPattern.test(value)) {
        error(
          `addresses.${key} must be a valid Ethereum address (got: ${value})`
        );
      }
    } else if (value && typeof value === "object" && "address" in value) {
      if (!addressPattern.test(value.address)) {
        error(
          `addresses.${key}.address must be a valid Ethereum address (got: ${value.address})`
        );
      }
      if (typeof value.creationBlock !== "number" || value.creationBlock < 0) {
        error(`addresses.${key}.creationBlock must be a non-negative number`);
      }
    }
  };

  Object.entries(config.addresses).forEach(([key, value]) => {
    if (key.startsWith("_") || key === "$schema") return;
    validateAddress(key, value);
  });

  log("Config validation passed", true);
}

/**
 * Loads and validates a whitelabel configuration from a JSON file
 */
export function loadConfig(configPath: string): WhitelabelConfig {
  log(`Loading config from: ${configPath}`);

  if (!fs.existsSync(configPath)) {
    error(`Config file not found: ${configPath}`);
  }

  try {
    const configContent = fs.readFileSync(configPath, "utf-8");
    const config = JSON.parse(configContent);
    validateConfig(config);
    return config;
  } catch (err: any) {
    if (err.message.includes("ERROR:")) {
      throw err;
    }
    error(`Failed to parse config file: ${err.message}`);
  }
}

/**
 * Loads configuration(s) and returns an array of WhitelabelConfig
 * Supports both single-chain and multi-chain config formats
 */
export function loadMultiChainConfig(
  configPath: string,
  chainFilter?: string
): WhitelabelConfig[] {
  log(`Loading config from: ${configPath}`);

  if (!fs.existsSync(configPath)) {
    error(`Config file not found: ${configPath}`);
  }

  try {
    const configContent = fs.readFileSync(configPath, "utf-8");
    const config = JSON.parse(configContent);

    // Import the type guard
    const { isMultiChainConfig } = require("./types");

    let chains: WhitelabelConfig[];

    if (isMultiChainConfig(config)) {
      // Multi-chain format
      log(`Detected multi-chain config with ${config.chains.length} chain(s)`);
      chains = config.chains;
    } else {
      // Single-chain format (backward compatibility)
      log("Detected single-chain config format");
      chains = [config];
    }

    // Apply chain filter if provided
    if (chainFilter) {
      const originalCount = chains.length;
      const originalChainNames = chains.map((c) => c.chainName);
      chains = chains.filter((c) =>
        c.chainName.toLowerCase().includes(chainFilter.toLowerCase())
      );
      log(
        `Chain filter "${chainFilter}" applied: ${chains.length}/${originalCount} chains selected`
      );

      if (chains.length === 0) {
        error(
          `No chains matched filter "${chainFilter}". Available chains: ${originalChainNames.join(", ")}`
        );
      }
    }

    // Validate all chain configs
    chains.forEach((chainConfig, index) => {
      log(`Validating chain ${index + 1}/${chains.length}: ${chainConfig.chainName}`);
      validateConfig(chainConfig);
    });

    return chains;
  } catch (err: any) {
    if (err.message.includes("ERROR:")) {
      throw err;
    }
    error(`Failed to parse config file: ${err.message}`);
  }
}

