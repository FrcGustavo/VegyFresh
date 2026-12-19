import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddWhatsappOrganizationConnection1793210005000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE whatsapp_order_settings
        ADD CONSTRAINT uq_whatsapp_order_settings_organization UNIQUE (organization_id),
        ADD COLUMN business_account_id varchar,
        ADD COLUMN display_phone_number varchar,
        ADD COLUMN encrypted_token text,
        ADD COLUMN token_expires_at timestamptz,
        ADD COLUMN reauthorization_required boolean NOT NULL DEFAULT false
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE whatsapp_order_settings
        DROP CONSTRAINT uq_whatsapp_order_settings_organization,
        DROP COLUMN business_account_id,
        DROP COLUMN display_phone_number,
        DROP COLUMN encrypted_token,
        DROP COLUMN token_expires_at,
        DROP COLUMN reauthorization_required
    `);
  }
}
