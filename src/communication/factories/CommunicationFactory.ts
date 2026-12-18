import type { IConnectionProvider } from "../interfaces/IConnectionProvider";
import { CableProvider } from "../providers/CableProvider";
import { ClassicBluetoothProvider } from "../providers/ClassicBluetoothProvider";
import { WifiProvider } from "../providers/WifiProvider";

/**
 * Enum para tipos de conexão suportados
 */
export enum ConnectionType {
  CABLE = "cable",
  BLUETOOTH_CLASSIC = "bluetooth_classic",
  WIFI = "wifi",
}

/**
 * Factory Method para criar providers de comunicação
 * Implementa o padrão Factory Method para desacoplar a criação
 * de instâncias de provedores de comunicação do cliente
 */
export class CommunicationFactory {
  /**
   * Cria um provider de comunicação baseado no tipo de conexão
   *
   * @param connectionType Tipo de conexão desejada
   * @param config Configurações específicas do provedor (depende do tipo)
   * @returns Uma instância de IConnectionProvider
   *
   * @example
   * // Criar provider para cabo
   * const cableProvider = CommunicationFactory.createProvider(ConnectionType.CABLE);
   *
   * @example
   * // Criar provider para Bluetooth Clássico (HC-05)
   * const btProvider = CommunicationFactory.createProvider(
   *   ConnectionType.BLUETOOTH_CLASSIC,
   *   { address: "AA:BB:CC:DD:EE:FF" }
   * );
   *
   * @example
   * // Criar provider para WiFi
   * const wifiProvider = CommunicationFactory.createProvider(
   *   ConnectionType.WIFI,
   *   { ip: "192.168.1.100", port: 8080 }
   * );
   */
  static createProvider(
    connectionType: ConnectionType,
    config?: any
  ): IConnectionProvider {
    switch (connectionType) {
      case ConnectionType.CABLE:
        return new CableProvider();

      case ConnectionType.BLUETOOTH_CLASSIC:
        if (!config?.address) {
          throw new Error(
            "Endereço do dispositivo Bluetooth não fornecido na configuração"
          );
        }
        return new ClassicBluetoothProvider(config.address as string);

      case ConnectionType.WIFI:
        // Sem ip/port explícitos, o WifiProvider já usa seu próprio default
        // (192.168.4.1:8080 — IP do Access Point criado pelo Pico W).
        return config?.ip || config?.port
          ? new WifiProvider(config?.ip as string, config?.port as number)
          : new WifiProvider();

      default:
        throw new Error(`Tipo de conexão não suportado: ${connectionType}`);
    }
  }

  /**
   * Cria um provider baseado em um identificador de string
   * Útil quando o tipo vem de configurações ou banco de dados
   *
   * @param connectionTypeString String identificador do tipo ("cable", "bluetooth_classic", "wifi")
   * @param config Configurações específicas do provedor
   * @returns Uma instância de IConnectionProvider
   */
  static createProviderByString(
    connectionTypeString: string,
    config?: any
  ): IConnectionProvider {
    const connectionType = connectionTypeString as ConnectionType;
    return this.createProvider(connectionType, config);
  }
}
