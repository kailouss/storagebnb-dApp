import { LOCAL_CHAIN_HEX, LOCAL_CHAIN_ID, LOCAL_RPC_URL } from "./config.js";
import { decodeError, el, shortAddr, showBanner } from "./dom.js";
import { state } from "./state.js";
import type { Eip1193Provider, Eip6963AnnounceEvent, Eip6963ProviderDetail } from "./types.js";

const discoveredProviders: Eip6963ProviderDetail[] = [];

export function initProviderDiscovery(): void {
  window.addEventListener("eip6963:announceProvider", (event: Event) => {
    const detail = (event as Eip6963AnnounceEvent).detail;
    if (!detail?.provider) return;
    discoveredProviders.push(detail);
  });
  window.dispatchEvent(new Event("eip6963:requestProvider"));
}

export function getInjectedProvider(): Eip1193Provider | null {
  const eip6963MetaMask = discoveredProviders.find(
    (p) => p.info.rdns === "io.metamask" || p.info.name.toLowerCase().includes("metamask")
  );
  if (eip6963MetaMask) return eip6963MetaMask.provider;
  if (discoveredProviders.length > 0) return discoveredProviders[0].provider;

  if (window.ethereum) {
    if (Array.isArray(window.ethereum.providers)) {
      const mm = window.ethereum.providers.find((p) => p.isMetaMask);
      return mm ?? window.ethereum.providers[0] ?? null;
    }
    return window.ethereum;
  }

  return null;
}

export function getMissingWalletMessage(): string {
  if (window.location.protocol === "file:") {
    return "MetaMask cannot inject on file:// URLs. Run `npx http-server` from the repo root and open http://127.0.0.1:8080/frontend/ instead.";
  }
  return "MetaMask was not detected in this browser tab. Make sure the MetaMask extension is installed, enabled for this browser profile (not Incognito/VS Code preview), and reload the page.";
}

function attachWalletListeners(injected: Eip1193Provider, onWalletChanged: () => void): void {
  if (state.injectedProvider === injected || typeof injected.on !== "function") return;
  state.injectedProvider = injected;
  injected.on("accountsChanged", onWalletChanged);
  injected.on("chainChanged", onWalletChanged);
}

export async function connectWallet(onConnected: () => Promise<void>): Promise<void> {
  const injected = getInjectedProvider();
  if (!injected) {
    showBanner(getMissingWalletMessage(), "error");
    return;
  }

  attachWalletListeners(injected, () => {
    void connectWallet(onConnected);
  });

  try {
    state.provider = new window.ethers.BrowserProvider(injected);
    await state.provider.send("eth_requestAccounts", []);
    state.signer = await state.provider.getSigner();
    state.account = await state.signer.getAddress();

    const network = await state.provider.getNetwork();
    state.chainId = network.chainId;

    el.accountValue.textContent = state.account;
    el.networkValue.textContent = `${network.name} (Chain ID ${network.chainId})`;
    el.connectBtn.textContent = `Connected: ${shortAddr(state.account)}`;

    if (state.chainId !== LOCAL_CHAIN_ID) {
      showBanner(
        `Connected on Chain ID ${state.chainId}. Click "Switch to Hardhat (31337)" for the local node.`,
        "info"
      );
    } else {
      showBanner(`Connected MetaMask account ${shortAddr(state.account)} on Hardhat Localhost.`, "success");
    }

    await onConnected();
  } catch (err: unknown) {
    showBanner(decodeError(err), "error");
  }
}

export async function switchToHardhatNetwork(onSwitched: () => Promise<void>): Promise<void> {
  const injected = getInjectedProvider();
  if (!injected) {
    showBanner(getMissingWalletMessage(), "error");
    return;
  }

  try {
    await injected.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: LOCAL_CHAIN_HEX }],
    });
  } catch (switchErr: unknown) {
    const code = (switchErr as { code?: number } | null)?.code;
    if (code === 4902) {
      try {
        await injected.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: LOCAL_CHAIN_HEX,
              chainName: "Hardhat Localhost",
              rpcUrls: [LOCAL_RPC_URL],
              nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
            },
          ],
        });
      } catch (addErr: unknown) {
        showBanner(decodeError(addErr), "error");
        return;
      }
    } else {
      showBanner(decodeError(switchErr), "error");
      return;
    }
  }

  if (state.account) {
    await connectWallet(onSwitched);
  }
}
