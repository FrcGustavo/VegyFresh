import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddWhatsappOrderSettings1793210004000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "whatsapp_order_settings" (
        "phone_number_id" varchar PRIMARY KEY,
        "organization_id" uuid NOT NULL,
        "bot_user_id" uuid NOT NULL,
        FOREIGN KEY ("organization_id", "bot_user_id")
          REFERENCES "users"("organization_id", "id") ON DELETE RESTRICT
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "whatsapp_order_settings"');
  }
}
