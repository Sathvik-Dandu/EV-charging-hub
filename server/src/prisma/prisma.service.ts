import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { DB_POOL_MAX, dbConnectionOptions } from './db-config';

const WARM_CONNECTIONS = Math.min(3, DB_POOL_MAX);
const KEEP_ALIVE_MS = 60_000;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private keepAlive?: NodeJS.Timeout;

  constructor() {
    super({ adapter: new PrismaPg(dbConnectionOptions()) });
  }

  // Opening a database connection is slow (seconds on a remote database), so open a few in the background and keep them.
  // Not awaited: the API starts listening straight away instead of waiting for every connection.
  async onModuleInit() {
    await this.$connect();
    Promise.all(Array.from({ length: WARM_CONNECTIONS }, () => this.$queryRaw`SELECT 1`)).catch(() => undefined);
    this.keepAlive = setInterval(() => this.$queryRaw`SELECT 1`.catch(() => undefined), KEEP_ALIVE_MS);
    this.keepAlive.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.keepAlive);
    await this.$disconnect();
  }
}
