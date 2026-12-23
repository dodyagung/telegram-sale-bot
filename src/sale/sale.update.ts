import { Start, Update, Ctx, InjectBot, Hears } from 'nestjs-telegraf';
import { SceneContext } from 'telegraf/scenes';
import { SaleService } from './sale.service';
import { Logger, OnModuleInit } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  RESET_DAY_MINUS_1_WEEK,
  SALE_DAY,
  TODAY_LONG,
  TODAY_SHORT,
  TODAY_TIME,
} from './sale.constant';
import { Context, Telegraf } from 'telegraf';
import {
  isAllowedToStart,
  leaveScene,
  sendMessageToGroup,
} from './sale.common';

@Update()
export class SaleUpdate implements OnModuleInit {
  constructor(
    private saleService: SaleService,
    @InjectBot() private bot: Telegraf<Context>,
  ) {}

  private readonly logger = new Logger(SaleUpdate.name);

  // Telegraf stops polling on an unhandled error unless one is registered here.
  onModuleInit() {
    this.bot.catch((error) => this.report(error));
  }

  private report(error: unknown) {
    // Message and stack only: a Telegram error also carries the outgoing text.
    this.logger.error(error instanceof Error ? error.stack : error);
    Sentry.captureException(error);
  }

  @Start()
  async onStart(@Ctx() ctx: SceneContext): Promise<void> {
    if (isAllowedToStart(ctx)) {
      await ctx.scene.enter('WELCOME_SCENE');
    } else {
      await leaveScene(ctx);
    }
  }

  @Hears(/.+/)
  async onFallback(@Ctx() ctx: SceneContext): Promise<void> {
    await leaveScene(ctx);
  }

  @Cron(CronExpression.EVERY_HOUR)
  async saleDayScheduler() {
    if (TODAY_SHORT() === SALE_DAY()) {
      this.logger.log(`Running sale day scheduler at ${TODAY_TIME()}`);
      const users = await this.saleService.getUsersWithScheduledSales();

      const messages: string[] = [];

      let index: number = 0;
      messages[index] = `🔥 **Today Hot Sale**\n\n`;
      messages[index] +=
        `It's **${TODAY_LONG()}**. Want to join the sale? [Chat me!](tg://user?id=${process.env.TELEGRAM_SALE_BOT_TOKEN!.split(':')[0]})\n\n`;

      users.forEach((user) => {
        let new_message = `💰 [${user.first_name}${user.last_name ? ' ' + user.last_name : ''}](tg://user?id=${user.id}) ${user.phone ? `(\`${user.phone}\`)` : ``}\n`;

        user.posts.forEach((post, index) => {
          if (index + 1 !== user.posts.length) {
            new_message += `├ ${post.post.replace(/\n/g, ' ')}\n`;
          } else {
            new_message += `└ ${post.post.replace(/\n/g, ' ')}\n`;
          }
        });

        new_message += `\n`;

        // if previous and new message length is too long
        if ((messages[index] + new_message).length >= 4000) {
          // move to next array
          index++;
          // set empty string so it can be appended later
          messages[index] = '';
        }

        messages[index] += new_message;
      });

      for (const message of messages) {
        // One rejected message must not hold back the rest.
        try {
          await sendMessageToGroup(
            this.bot.telegram,
            process.env.TELEGRAM_GROUP_ID!,
            message,
          );
        } catch (error) {
          this.report(error);
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async resetDayScheduler() {
    if (TODAY_SHORT() === RESET_DAY_MINUS_1_WEEK()) {
      this.logger.log(`Running reset day scheduler at ${TODAY_TIME()}`);
      await this.saleService.disableAllEnabledPosts();
    }
  }
}
