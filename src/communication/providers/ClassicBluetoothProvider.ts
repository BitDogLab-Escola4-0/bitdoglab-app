import type { IConnectionProvider } from '../interfaces/IConnectionProvider';

export interface ClassicBluetoothDevice {
  id: string;
  name: string;
  address: string;
  class?: number;
}

export interface BluetoothSerialPlugin {
  connect(
    macAddress: string,
    success: () => void,
    failure: (error: unknown) => void,
  ): void;
  connectInsecure?(
    macAddress: string,
    success: () => void,
    failure: (error: unknown) => void,
  ): void;
  disconnect(success: () => void, failure: (error: unknown) => void): void;
  list(
    success: (devices: ClassicBluetoothDevice[]) => void,
    failure: (error: unknown) => void,
  ): void;
  discoverUnpaired?(
    success: (devices: ClassicBluetoothDevice[]) => void,
    failure: (error: unknown) => void,
  ): void;
  isEnabled(success: () => void, failure: () => void): void;
  enable(success: () => void, failure: () => void): void;
  write(
    data: string | ArrayBuffer | Uint8Array,
    success: () => void,
    failure: (error: unknown) => void,
  ): void;
  subscribe(
    delimiter: string,
    success: (data: string) => void,
    failure: (error: unknown) => void,
  ): void;
  unsubscribe(success: () => void, failure: (error: unknown) => void): void;
}

export function getBluetoothSerial(): BluetoothSerialPlugin | undefined {
  return (window as unknown as { bluetoothSerial?: BluetoothSerialPlugin })
    .bluetoothSerial;
}

function toError(error: unknown, fallback: string): Error {
  if (error instanceof Error) return error;
  if (typeof error === 'string' && error.trim()) return new Error(error);
  return new Error(fallback);
}

/**
 * Provider para conexão via Bluetooth Clássico (HC-05 / SPP)
 * Utiliza o plugin cordova-plugin-bluetooth-serial (window.bluetoothSerial).
 */
export class ClassicBluetoothProvider implements IConnectionProvider {
  private deviceAddress: string;
  private isConnectedFlag = false;
  private onDataCallback: ((data: string) => void) | null = null;
  private onErrorCallback: ((error: Error) => void) | null = null;

  constructor(deviceAddress: string) {
    this.deviceAddress = deviceAddress;
  }

  async connect(): Promise<void> {
    const bluetoothSerial = getBluetoothSerial();
    if (!bluetoothSerial) {
      const err = new Error(
        'Bluetooth Clássico disponível apenas no aplicativo mobile (Android)',
      );
      this.onErrorCallback?.(err);
      throw err;
    }

    try {
      await this.connectWithFallback(bluetoothSerial, this.deviceAddress);
      this.isConnectedFlag = true;
      this.startReading(bluetoothSerial);
    } catch (error) {
      const err = toError(error, 'Falha ao conectar via Bluetooth Clássico');
      this.isConnectedFlag = false;
      this.onErrorCallback?.(err);
      throw err;
    }
  }

  async disconnect(): Promise<void> {
    const bluetoothSerial = getBluetoothSerial();
    if (!bluetoothSerial || !this.isConnectedFlag) {
      this.isConnectedFlag = false;
      return;
    }

    try {
      await new Promise<void>((resolve) => {
        bluetoothSerial.unsubscribe(
          () => resolve(),
          () => resolve(),
        );
      });

      await new Promise<void>((resolve, reject) => {
        bluetoothSerial.disconnect(
          () => resolve(),
          (error) => reject(toError(error, 'Falha ao desconectar Bluetooth')),
        );
      });
    } catch (error) {
      const err = toError(error, 'Falha ao desconectar Bluetooth');
      this.onErrorCallback?.(err);
      throw err;
    } finally {
      this.isConnectedFlag = false;
    }
  }

  async sendCommand(command: string): Promise<void> {
    const bluetoothSerial = getBluetoothSerial();
    if (!bluetoothSerial || !this.isConnectedFlag) {
      const err = new Error('Não conectado ao dispositivo Bluetooth');
      this.onErrorCallback?.(err);
      throw err;
    }

    try {
      const payload = `${command.replace(/[\r\n]+$/, '')}\r\n`;
      await new Promise<void>((resolve, reject) => {
        bluetoothSerial.write(
          payload,
          () => resolve(),
          (error) =>
            reject(toError(error, 'Falha ao enviar comando via Bluetooth')),
        );
      });
    } catch (error) {
      const err = toError(error, 'Falha ao enviar comando via Bluetooth');
      this.onErrorCallback?.(err);
      throw err;
    }
  }

  isConnected(): boolean {
    return this.isConnectedFlag;
  }

  getConnectionType(): string {
    return 'BLUETOOTH_CLASSIC';
  }

  onData(callback: (data: string) => void): void {
    this.onDataCallback = callback;
  }

  onError(callback: (error: Error) => void): void {
    this.onErrorCallback = callback;
  }

  private connectWithFallback(
    bluetoothSerial: BluetoothSerialPlugin,
    address: string,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      bluetoothSerial.connect(
        address,
        () => resolve(),
        (connectError) => {
          if (!bluetoothSerial.connectInsecure) {
            reject(toError(connectError, 'Falha ao conectar ao HC-05'));
            return;
          }

          bluetoothSerial.connectInsecure(
            address,
            () => resolve(),
            (insecureError) =>
              reject(
                toError(
                  insecureError ?? connectError,
                  'Falha ao conectar ao HC-05',
                ),
              ),
          );
        },
      );
    });
  }

  private startReading(bluetoothSerial: BluetoothSerialPlugin): void {
    bluetoothSerial.subscribe(
      '\n',
      (data: string) => {
        this.onDataCallback?.(data.trim());
      },
      (error) => {
        if (this.isConnectedFlag) {
          this.isConnectedFlag = false;
          this.onErrorCallback?.(
            toError(error, 'Conexão Bluetooth perdida'),
          );
        }
      },
    );
  }
}
