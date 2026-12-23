import { Injectable, OnModuleDestroy } from '@nestjs/common';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import { Pool } from 'pg';
import type { Contract } from './contract.d';
import contractJson from './contract.json';
import { databaseConnection } from './database';

export const contract = contractFromJson<Contract>(contractJson);
export type { Models } from './contract.d';

@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly db = postgres({ contract, pg: new Pool(databaseConnection) });

  async onModuleDestroy() {
    await this.db.close();
  }
}
