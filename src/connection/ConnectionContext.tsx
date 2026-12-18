import React, { createContext, useState, useContext, useEffect, useCallback } from "react";
import {
  CommunicationFactory,
  ConnectionType,
} from "../communication/factories/CommunicationFactory";
import type { IConnectionProvider } from "../communication/interfaces/IConnectionProvider";
import {
  type ClassicBluetoothDevice,
  getBluetoothSerial,
} from "../communication/providers/ClassicBluetoothProvider";
import { BleClient } from "@capacitor-community/bluetooth-le";

// Re-exporta ConnectionType da factory como fonte única da verdade
export { ConnectionType } from "../communication/factories/CommunicationFactory";

export const DEFAULT_WIFI_IP = "192.168.4.1"; // IP fixo do Access Point criado pelo Pico W (ver wifi.py -> AP_IP)
export const DEFAULT_WIFI_PORT = 8080;

interface ConnectionContextType {
  isConnected: boolean;
  connectionType: ConnectionType | null;

  // Dispositivos descobertos durante o scan
  availableClassicDevices: ClassicBluetoothDevice[];

  // Métodos de conexão
  connectCable: () => Promise<void>;
  connectBluetoothClassic: (address: string) => Promise<void>;
  connectWifi: (ip?: string, port?: number) => Promise<void>;
  disconnect: () => Promise<void>;

  // Envio de comandos
  sendCommand: (command: string) => Promise<void>;

  // Escaneamento
  scanClassicDevices: () => Promise<void>;
}

const ConnectionContext = createContext<ConnectionContextType | undefined>(undefined);

export const ConnectionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [connectionType, setConnectionType] = useState<ConnectionType | null>(null);
  const [provider, setProvider] = useState<IConnectionProvider | null>(null);
  const [availableClassicDevices, setAvailableClassicDevices] = useState<
    ClassicBluetoothDevice[]
  >([]);

  // ==================== Utilitários internos ====================

  const resetConnection = useCallback(() => {
    setIsConnected(false);
    setConnectionType(null);
    setProvider(null);
  }, []);

  /**
   * Desconecta o provider atual se existir, sem lançar erro.
   * Usado antes de trocar de tipo de conexão.
   */
  const disconnectCurrent = useCallback(async () => {
    if (provider) {
      try {
        await provider.disconnect();
      } catch (err) {
        console.warn("Aviso ao desconectar provider anterior:", err);
      }
    }
  }, [provider]);

  // ==================== Handlers do provider ====================

  const handleData = useCallback((data: string) => {
    console.log("📨 Dados recebidos:", data);
  }, []);

  const handleError = useCallback(
    (error: Error) => {
      console.error("❌ Erro no provider:", error);
      resetConnection();
    },
    [resetConnection]
  );

  // ==================== Métodos de conexão ====================

  /**
   * Conecta via cabo (Web Serial API).
   */
  const connectCable = useCallback(async () => {
    await disconnectCurrent();
    try {
      const newProvider = CommunicationFactory.createProvider(ConnectionType.CABLE);
      newProvider.onData(handleData);
      newProvider.onError(handleError);
      await newProvider.connect();
      setProvider(newProvider);
      setConnectionType(ConnectionType.CABLE);
      setIsConnected(true);
      console.log("✅ Conectado via cabo");
    } catch (err) {
      resetConnection();
      throw err;
    }
  }, [disconnectCurrent, handleData, handleError, resetConnection]);

  /**
   * Conecta via Bluetooth Clássico.
   * @param address Endereço MAC do dispositivo (ex: "AA:BB:CC:DD:EE:FF")
   */
  const connectBluetoothClassic = useCallback(
    async (address: string) => {
      await disconnectCurrent();
      try {
        const newProvider = CommunicationFactory.createProvider(
          ConnectionType.BLUETOOTH_CLASSIC,
          { address }
        );
        newProvider.onData(handleData);
        newProvider.onError(handleError);
        await newProvider.connect();
        setProvider(newProvider);
        setConnectionType(ConnectionType.BLUETOOTH_CLASSIC);
        setIsConnected(true);
        console.log("✅ Conectado via Bluetooth Clássico");
      } catch (err) {
        resetConnection();
        throw err;
      }
    },
    [disconnectCurrent, handleData, handleError, resetConnection]
  );

  /**
   * Conecta via WiFi (WebSocket).
   */
  const connectWifi = useCallback(
    async (ip: string = DEFAULT_WIFI_IP, port: number = DEFAULT_WIFI_PORT) => {
      await disconnectCurrent();
      try {
        const newProvider = CommunicationFactory.createProvider(ConnectionType.WIFI, {
          ip,
          port,
        });
        newProvider.onData(handleData);
        newProvider.onError(handleError);
        await newProvider.connect();
        setProvider(newProvider);
        setConnectionType(ConnectionType.WIFI);
        setIsConnected(true);
        console.log("✅ Conectado via WiFi");
      } catch (err) {
        resetConnection();
        throw err;
      }
    },
    [disconnectCurrent, handleData, handleError, resetConnection]
  );

  /**
   * Desconecta do provider atual.
   */
  const disconnect = useCallback(async () => {
    try {
      await disconnectCurrent();
    } finally {
      resetConnection();
      console.log("✅ Desconectado");
    }
  }, [disconnectCurrent, resetConnection]);

  /**
   * Envia um comando MicroPython para a placa.
   */
  const sendCommand = useCallback(
    async (command: string) => {
      if (!provider || !isConnected) {
        throw new Error("Não conectado a nenhum dispositivo");
      }
      try {
        await provider.sendCommand(command);
      } catch (err) {
        console.error("Erro ao enviar comando:", err);
        throw new Error("Falha ao enviar comando ao dispositivo");
      }
    },
    [provider, isConnected]
  );

  // ==================== Escaneamento ====================

  const scanClassicDevices = useCallback(async () => {
    const bluetoothSerial = getBluetoothSerial();
    if (!bluetoothSerial) {
      throw new Error(
        "Bluetooth Clássico disponível apenas no aplicativo mobile (Android)"
      );
    }

    // Garante permissões de Bluetooth em tempo de execução no Android 12+
    await BleClient.initialize({ androidNeverForLocation: true }).catch(() => {});

    // Garante que o adaptador Bluetooth está ligado
    const isEnabled = await new Promise<boolean>((resolve) => {
      bluetoothSerial.isEnabled(
        () => resolve(true),
        () => resolve(false)
      );
    });

    if (!isEnabled) {
      await new Promise<void>((resolve, reject) => {
        bluetoothSerial.enable(
          () => resolve(),
          () => reject(new Error("Ative o Bluetooth do dispositivo para buscar"))
        );
      });
    }

    const pairedDevices = await new Promise<ClassicBluetoothDevice[]>(
      (resolve, reject) => {
        bluetoothSerial.list(
          (devices) => resolve(devices ?? []),
          (err) =>
            reject(
              new Error(
                typeof err === "string"
                  ? err
                  : "Falha ao listar dispositivos Bluetooth pareados"
              )
            )
        );
      }
    );

    setAvailableClassicDevices(pairedDevices);

    if (bluetoothSerial.discoverUnpaired) {
      try {
        const unpairedDevices = await new Promise<ClassicBluetoothDevice[]>(
          (resolve) => {
            bluetoothSerial.discoverUnpaired?.(
              (devices) => resolve(devices ?? []),
              () => resolve([])
            );
          }
        );

        if (unpairedDevices.length > 0) {
          setAvailableClassicDevices((prev) => {
            const seen = new Set(prev.map((d) => d.address));
            const merged = [...prev];
            for (const device of unpairedDevices) {
              if (device.address && !seen.has(device.address)) {
                seen.add(device.address);
                merged.push(device);
              }
            }
            return merged;
          });
        }
      } catch {
        // Ignora falha na descoberta de não pareados; pareados já foram listados
      }
    }
  }, []);

  // ==================== Cleanup ====================

  useEffect(() => {
    return () => {
      if (provider) {
        provider.disconnect().catch(console.error);
      }
    };
  }, [provider]);

  return (
    <ConnectionContext.Provider
      value={{
        isConnected,
        connectionType,
        availableClassicDevices,
        connectCable,
        connectBluetoothClassic,
        connectWifi,
        disconnect,
        sendCommand,
        scanClassicDevices,
      }}
    >
      {children}
    </ConnectionContext.Provider>
  );
};

export const useConnection = () => {
  const context = useContext(ConnectionContext);
  if (!context) throw new Error("useConnection must be used within a ConnectionProvider");
  return context;
};""