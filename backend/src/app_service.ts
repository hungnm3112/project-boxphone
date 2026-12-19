import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

export interface HealthCheckStatus {
  service: string;
  status: 'ok' | 'degraded';
  database: 'connected' | 'disconnected';
  timestamp: string;
}

@Injectable()
export class AppService {
  constructor(
    @InjectConnection() private readonly mongo_connection: Connection,
  ) {}

  get_health_status(): HealthCheckStatus {
    const is_db_connected = Number(this.mongo_connection.readyState) === 1;
    return {
      service: 'boxphone-backend',
      status: is_db_connected ? 'ok' : 'degraded',
      database: is_db_connected ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    };
  }
}
