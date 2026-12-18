import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Header } from "@/components/Header";
import { useNavigate } from "react-router-dom";
import { useConnection, DEFAULT_WIFI_IP, DEFAULT_WIFI_PORT } from "../connection/ConnectionContext";

// 🔄 Tipos de conexão
type ConnectionType = "cable" | "bluetooth_classic" | "wifi";

interface ConnectionState {
  loading: boolean;
  error: string | null;
  selectedConnectionType: ConnectionType;
  scanning: boolean;
  selectedDevice: string | null;
  wifiIp: string;                           // 🆕 Campos WiFi
  wifiPort: string;
}

const INITIAL_STATE: ConnectionState = {
  loading: false,
  error: null,
  selectedConnectionType: "cable",
  scanning: false,
  selectedDevice: null,
  wifiIp: DEFAULT_WIFI_IP,
  wifiPort: String(DEFAULT_WIFI_PORT),
};

const MESSAGES = {
  connected: "Você está conectado à placa",
  disconnected: "Antes de começar, primeiro conecte-se com a placa",
  selectDevice: "Selecione um dispositivo Bluetooth",
  scanningHint: "Isso pode levar alguns segundos...",
  noDevices: "Nenhum dispositivo encontrado",
  availableDevices: "Dispositivos disponíveis:",
  connectionMethod: "Escolha o método de conexão:",
  continue: "Continuar para Componentes",
  errors: {
    scanFailed: "Falha ao buscar dispositivos Bluetooth",
    disconnectFailed: "Falha ao desconectar",
    connectFailed: "Falha ao conectar",
  },
  buttons: {
    processing: "Processando...",
    disconnect: "Desconectar",
    scanning: "Buscando...",
    scan: "Buscar dispositivos",
    connectCable: "Conectar via cabo",
    connectBluetoothClassic: "Conectar via Bluetooth Clássico",
    connectWifi: "Conectar via WiFi", // 🆕
  },
  connectionTypes: {
    cable: "Conexão via cabo",
    bluetooth_classic: "Conexão Bluetooth Clássico",
    wifi: "Conexão via WiFi", // 🆕
  },
} as const;

export default function Connection() {
  const navigate = useNavigate();
  
  const {
    isConnected,
    availableClassicDevices,
    connectCable,
    connectBluetoothClassic,
    connectWifi,
    disconnect,
    scanClassicDevices,
  } = useConnection();

  const [state, setState] = useState<ConnectionState>(INITIAL_STATE);

  const updateState = useCallback((updates: Partial<ConnectionState>) => {
    setState(prev => ({ ...prev, ...updates }));
  }, []);

  const handleScanClassic = useCallback(async () => {
    try {
      updateState({ scanning: true, error: null });
      await scanClassicDevices();
    } catch (err: any) {
      updateState({ error: err.message || MESSAGES.errors.scanFailed });
    } finally {
      updateState({ scanning: false });
    }
  }, [scanClassicDevices, updateState]);

  const clearError = useCallback(() => {
    updateState({ error: null });
  }, [updateState]);

  // 🔄 Conectar de acordo com o tipo
  const handleConnect = useCallback(async () => {
    try {
      updateState({ loading: true, error: null });

      if (state.selectedConnectionType === "cable") {
        await connectCable();
      } else if (state.selectedConnectionType === "bluetooth_classic") {
        if (!state.selectedDevice) {
          updateState({ error: MESSAGES.selectDevice, loading: false });
          return;
        }
        await connectBluetoothClassic(state.selectedDevice);
      } else if (state.selectedConnectionType === "wifi") {
        await connectWifi(state.wifiIp, Number(state.wifiPort));
      }

      navigate("/components");
    } catch (err: any) {
      updateState({ error: err.message || MESSAGES.errors.connectFailed });
    } finally {
      updateState({ loading: false });
    }
  }, [
    state.selectedConnectionType,
    state.selectedDevice,
    state.wifiIp,
    state.wifiPort,
    connectCable,
    connectBluetoothClassic,
    connectWifi,
    navigate,
    updateState
  ]);

  const handleDisconnect = useCallback(async () => {
    try {
      updateState({ loading: true });
      await disconnect();
      clearError();
    } catch (err: any) {
      updateState({ error: err.message || MESSAGES.errors.disconnectFailed });
    } finally {
      updateState({ loading: false });
    }
  }, [disconnect, clearError, updateState]);

  const handleConnection = useCallback(() => {
    return isConnected ? handleDisconnect() : handleConnect();
  }, [isConnected, handleDisconnect, handleConnect]);

  const handleConnectionTypeChange = useCallback((type: ConnectionType) => {
    updateState({
      selectedConnectionType: type,
      selectedDevice: null,
    });
  }, [updateState]);

  const isConnectDisabled = useCallback(() => {
    if (state.loading) return true;

    if (state.selectedConnectionType === "bluetooth_classic" && !state.selectedDevice && !isConnected) {
      return true;
    }
    if (state.selectedConnectionType === "wifi" && (!state.wifiIp || !state.wifiPort) && !isConnected) {
      return true;
    }
    return false;
  }, [state, isConnected]);

  const getConnectButtonText = useCallback(() => {
    if (state.loading) return MESSAGES.buttons.processing;
    if (isConnected) return MESSAGES.buttons.disconnect;

    switch (state.selectedConnectionType) {
      case "cable": return MESSAGES.buttons.connectCable;
      case "bluetooth_classic": return MESSAGES.buttons.connectBluetoothClassic;
      case "wifi": return MESSAGES.buttons.connectWifi; // 🆕
      default: return MESSAGES.buttons.connectCable;
    }
  }, [state.loading, state.selectedConnectionType, isConnected]);


  // 🆕 Seção de conexão WiFi
  const renderWifiSection = () => (
    <div className="mb-4 border rounded-md p-3">
      <h3 className="text-sm font-semibold mb-2">Configuração WiFi</h3>
      <div className="flex gap-2 mb-2">
        <input
          type="text"
          value={state.wifiIp}
          onChange={e => updateState({ wifiIp: e.target.value })}
          placeholder="IP do dispositivo"
          className="border rounded px-2 py-1 text-sm flex-1"
        />
        <input
          type="number"
          value={state.wifiPort}
          onChange={e => updateState({ wifiPort: e.target.value })}
          placeholder="Porta"
          className="border rounded px-2 py-1 text-sm w-20"
        />

      </div>
    </div>
  );

  // 🎛️ Seletor de tipo de conexão
  const renderConnectionTypeSelector = () => (
    <div className="mb-4">
      <h2 className="text-ubuntu font-medium mb-2">{MESSAGES.connectionMethod}</h2>
      <div className="flex flex-col gap-2">
        {Object.entries(MESSAGES.connectionTypes).map(([key, label]) => (
          <label key={key} className="flex items-center">
            <input
              type="radio"
              name="connectionType"
              checked={state.selectedConnectionType === key}
              onChange={() => handleConnectionTypeChange(key as ConnectionType)}
              className="mr-2"
            />
            {label}
          </label>
        ))}

      </div>
    </div>
  );

  // 🔵 Seção de conexão Bluetooth Clássico (HC-05)
  const renderClassicBluetoothSection = () => (
    <div className="mb-4 rounded-md border p-3">
      <h3 className="mb-2 font-semibold text-sm">
        Dispositivos Bluetooth Clássico (HC-05)
      </h3>

      <div className="mb-3 flex gap-2">
        <Button
          type="button"
          onClick={handleScanClassic}
          disabled={state.scanning || state.loading}
          className="flex-1 text-xs"
        >
          {state.scanning ? MESSAGES.buttons.scanning : MESSAGES.buttons.scan}
        </Button>
      </div>

      {state.scanning && (
        <p className="mb-2 text-gray-500 text-xs italic">
          {MESSAGES.scanningHint}
        </p>
      )}

      {availableClassicDevices.length === 0 ? (
        <p className="text-gray-500 text-xs">
          {MESSAGES.noDevices}. Certifique-se de que o HC-05 está ligado e
          pareado no Android.
        </p>
      ) : (
        <div className="space-y-1">
          <p className="font-medium text-gray-700 text-xs">
            {MESSAGES.availableDevices}
          </p>
          {availableClassicDevices.map((device) => {
            const isSelected = state.selectedDevice === device.address;
            return (
              <button
                key={device.address}
                type="button"
                onClick={() => updateState({ selectedDevice: device.address })}
                className={`flex w-full items-center justify-between rounded border px-3 py-2 text-left text-xs transition-colors ${
                  isSelected
                    ? "border-blue-500 bg-blue-50 font-medium text-blue-900"
                    : "border-gray-200 hover:bg-gray-50"
                }`}
              >
                <div>
                  <div className="font-medium">
                    {device.name || "Dispositivo sem nome"}
                  </div>
                  <div className="text-[10px] text-gray-400">
                    {device.address}
                  </div>
                </div>
                {isSelected && (
                  <span className="font-bold text-blue-600">✓</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="p-4">
      <Header title="Conexão" />
      {renderConnectionTypeSelector()}

      {state.selectedConnectionType === "bluetooth_classic" &&
        renderClassicBluetoothSection()}

      {state.selectedConnectionType === "wifi" && renderWifiSection()}

      {state.error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
          {state.error}
        </div>
      )}

      <Button
        onClick={handleConnection}
        disabled={isConnectDisabled()}
        className="w-full"
      >
        {getConnectButtonText()}
      </Button>
    </div>
  );
}