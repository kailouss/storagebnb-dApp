import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// Deploys StorageBnb with no constructor arguments.
export default buildModule("StorageBnbModule", (m) => {
  const storageBnb = m.contract("StorageBnb");
  return { storageBnb };
});
