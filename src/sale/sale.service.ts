import { Injectable } from '@nestjs/common';
// import { Cron } from '@nestjs/schedule';
import { PrismaService } from 'src/prisma/prisma.service';
import type { Models } from 'src/prisma/prisma.service';
import { NOW } from './sale.constant';

export type NewSale = Omit<Models.public_posts, 'id' | 'users' | 'user_id'> & {
  user_id: string;
};

@Injectable()
export class SaleService {
  constructor(private prismaService: PrismaService) {}

  // @Cron('0 */4 * * * *') // every 4 minutes
  // async ping() {
  //   await this.prismaService.$queryRaw`select 1`;
  // }

  private get posts() {
    return this.prismaService.db.orm.public.posts;
  }

  private get users() {
    return this.prismaService.db.orm.public.users;
  }

  async addSale(post: NewSale): Promise<void> {
    // varchar columns are branded strings; the length is enforced by the database
    await this.posts.create({
      ...post,
      user_id: post.user_id as Models.public_posts['user_id'],
    });
  }

  async getSalesSortedByText(
    user_id: string,
  ): Promise<{ id: number; is_enabled: boolean; post: string }[]> {
    return await this.posts
      .select('id', 'is_enabled', 'post')
      .where({ user_id, is_deleted: false })
      .orderBy((p) => p.post.asc())
      .all();
  }

  async disableAllEnabledPosts(): Promise<void> {
    await this.posts
      .where({ is_enabled: true })
      .updateAll({ is_enabled: false, updated_at: NOW() });
  }

  async getUsersWithScheduledSales() {
    return await this.users
      .select('id', 'first_name', 'last_name', 'phone')
      .include('posts', (posts) =>
        posts
          .select('post')
          .where({ is_enabled: true, is_deleted: false })
          .orderBy((p) => p.post.asc()),
      )
      .where((u) => u.posts.some({ is_enabled: true, is_deleted: false }))
      .orderBy((u) => u.first_name.asc())
      .all();
  }

  async getSale(id: number): Promise<{ post: string } | null> {
    return await this.posts.select('post').where({ id }).first();
  }

  async editSale(id: number, user_id: string, post: string): Promise<void> {
    await this.posts
      .where({ id, user_id })
      .updateFirst({ post, updated_at: NOW() });
  }

  async toggleSale(
    id: number,
    user_id: string,
    is_enabled: boolean,
  ): Promise<void> {
    await this.posts
      .where({ id, user_id })
      .updateFirst({ is_enabled, updated_at: NOW() });
  }

  async deleteSale(id: number, user_id: string): Promise<void> {
    await this.posts
      .where({ id, user_id })
      .updateFirst({ is_deleted: true, updated_at: NOW() });
  }

  // async countPosts(
  //   user_id: string,
  // ): Promise<{ enabled: number; disabled: number }> {
  //   return {
  //     enabled: await this.prismaService.posts.count({
  //       where: { user_id, is_enabled: true, is_deleted: false },
  //     }),
  //     disabled: await this.prismaService.posts.count({
  //       where: { user_id, is_enabled: false, is_deleted: false },
  //     }),
  //   };
  // }

  async createOrUpdateUser(
    id: string,
    username: string,
    first_name: string,
    last_name: string,
  ): Promise<void> {
    await this.users.upsert({
      create: {
        id,
        username,
        first_name,
        last_name,
        created_at: NOW(),
        updated_at: NOW(),
      },
      update: { username, first_name, last_name, updated_at: NOW() },
    });
  }

  async getPhone(id: string): Promise<{ phone: string | null } | null> {
    return await this.users.select('phone').where({ id }).first();
  }

  async editPhone(id: string, phone: string | null): Promise<void> {
    await this.users.where({ id }).updateFirst({ phone, updated_at: NOW() });
  }
}
