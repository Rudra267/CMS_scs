import nextEnv from "@next/env";
import pg from "pg";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());

const client = new pg.Client({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
  connectionTimeoutMillis: 10_000,
});

try {
  await client.connect();
  await client.query(
    "CREATE SCHEMA IF NOT EXISTS cms_managment AUTHORIZATION krishna",
  );

  await client.query(`
    CREATE TABLE IF NOT EXISTS cms_managment.why_choose_us_section (
      id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      eyebrow varchar(100) NOT NULL,
      heading varchar(200) NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.why_choose_us_cards (
      id serial PRIMARY KEY,
      title varchar(150) NOT NULL,
      heading varchar(200) NOT NULL DEFAULT '',
      description text NOT NULL DEFAULT '',
      sort_order integer NOT NULL CHECK (sort_order > 0),
      color varchar(7) NOT NULL CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
      image_name varchar(255) NOT NULL DEFAULT '',
      background_image text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.global_standards_section (
      id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      subheading varchar(100) NOT NULL,
      heading varchar(200) NOT NULL,
      description text NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.global_standards_cards (
      id serial PRIMARY KEY,
      title varchar(150) NOT NULL,
      description text NOT NULL DEFAULT '',
      sort_order integer NOT NULL CHECK (sort_order > 0),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.facilities_section (
      id serial PRIMARY KEY,
      eyebrow varchar(100) NOT NULL,
      heading varchar(200) NOT NULL,
      heading_highlight varchar(200) NOT NULL DEFAULT '',
      description text NOT NULL DEFAULT '',
      button_text varchar(100) NOT NULL,
      button_link text NOT NULL,
      branch_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    ALTER TABLE cms_managment.facilities_section
      ADD COLUMN IF NOT EXISTS heading_highlight varchar(200) NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';

    UPDATE cms_managment.facilities_section
    SET heading = 'Spaces Built For', heading_highlight = 'Comfort And Growth',
        description = 'Modern spaces that support learning, wellbeing, and student life.'
    WHERE heading = 'Nurturing Growth Beyond Academics' AND heading_highlight = '' AND description = '';

    UPDATE cms_managment.facilities_section
    SET description = 'Modern spaces that support learning, wellbeing, and student life.'
    WHERE description = 'Practical labs, sports spaces, library corners, transport, hostels, and digital classrooms designed to support productive student life.';

    CREATE TABLE IF NOT EXISTS cms_managment.facilities_cards (
      id serial PRIMARY KEY,
      title varchar(150) NOT NULL,
      heading varchar(200) NOT NULL DEFAULT '',
      description text NOT NULL DEFAULT '',
      sort_order integer NOT NULL CHECK (sort_order > 0),
      image_name varchar(255) NOT NULL DEFAULT '',
      background_image text NOT NULL DEFAULT '',
      branch_id integer,
      corporate_card_id integer,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    ALTER TABLE cms_managment.facilities_cards
      ADD COLUMN IF NOT EXISTS heading varchar(200) NOT NULL DEFAULT '';
    UPDATE cms_managment.facilities_cards
      SET heading = title
      WHERE heading = '';

    CREATE TABLE IF NOT EXISTS cms_managment.stories_news_section (
      id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      stories_eyebrow varchar(100) NOT NULL DEFAULT 'PARENT STORIES',
      stories_heading varchar(200) NOT NULL DEFAULT 'Voices That Inspire',
      news_eyebrow varchar(100) NOT NULL DEFAULT 'NEWS & EVENTS',
      news_heading varchar(200) NOT NULL DEFAULT 'Stay Updated With Our Latest Happenings',
      button_text varchar(100) NOT NULL DEFAULT 'View All',
      button_link text NOT NULL DEFAULT '#news-events',
      branch_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.parent_stories (
      id serial PRIMARY KEY,
      quote text NOT NULL,
      author varchar(200) NOT NULL DEFAULT '',
      link text NOT NULL DEFAULT '',
      image_name varchar(255) NOT NULL DEFAULT '',
      image_url text NOT NULL DEFAULT '',
      stars smallint NOT NULL DEFAULT 5 CHECK (stars BETWEEN 1 AND 5),
      sort_order integer NOT NULL CHECK (sort_order > 0),
      branch_id integer,
      corporate_card_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.news_events (
      id serial PRIMARY KEY,
      title varchar(200) NOT NULL,
      event_date varchar(100) NOT NULL DEFAULT '',
      description text NOT NULL DEFAULT '',
      image_name varchar(255) NOT NULL DEFAULT '',
      image_url text NOT NULL DEFAULT '',
      link text NOT NULL DEFAULT '',
      sort_order integer NOT NULL CHECK (sort_order > 0),
      branch_id integer,
      corporate_card_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.admissions_cta_section (
      id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      subheading varchar(150) NOT NULL DEFAULT 'READY TO SHAPE',
      heading varchar(200) NOT NULL DEFAULT 'YOUR CHILD''S FUTURE?',
      description text NOT NULL DEFAULT '',
      button_text varchar(100) NOT NULL DEFAULT 'Apply Now',
      button_link text NOT NULL DEFAULT '#admissions',
      badge_title varchar(100) NOT NULL DEFAULT 'ADMISSIONS',
      badge_year varchar(100) NOT NULL DEFAULT '2024 - 2025',
      badge_link text NOT NULL DEFAULT '#admissions',
      image_name varchar(255) NOT NULL DEFAULT '',
      image_url text NOT NULL DEFAULT '',
      branch_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.admissions_page_content (
      id serial PRIMARY KEY,
      subheading varchar(150) NOT NULL DEFAULT 'ADMISSIONS 2024 - 2025',
      heading varchar(250) NOT NULL DEFAULT 'A simple path to join the next generation',
      heading_highlight varchar(100) NOT NULL DEFAULT 'join',
      description text NOT NULL DEFAULT 'The admissions experience is clear, welcoming, and action-oriented, matching the homepage style with quick steps, important checkpoints, and parent-friendly guidance.',
      button_text varchar(100) NOT NULL DEFAULT 'Enquire Now',
      button_link text NOT NULL DEFAULT '#admission-enquiry',
      secondary_button_text varchar(100) NOT NULL DEFAULT 'Plan Visit',
      secondary_button_link text NOT NULL DEFAULT '#campus-visit',
      badge_title varchar(100) NOT NULL DEFAULT 'ADMISSIONS',
      badge_year varchar(100) NOT NULL DEFAULT '2024 - 2025',
      badge_link text NOT NULL DEFAULT '#admissions',
      image_name varchar(255) NOT NULL DEFAULT '',
      image_url text NOT NULL DEFAULT '',
      steps_eyebrow varchar(100) NOT NULL DEFAULT 'ADMISSION STEPS',
      steps_heading varchar(200) NOT NULL DEFAULT 'Admission Steps',
      steps jsonb NOT NULL DEFAULT '[{"description":"Submit an enquiry for the preferred grade and campus."},{"description":"Meet the counsellor to understand curriculum, facilities, and timings."},{"description":"Complete student interaction or assessment where required."},{"description":"Finish documentation and receive onboarding details."}]'::jsonb,
      branch_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.gallery_page_content (
      id serial PRIMARY KEY,
      subheading varchar(150) NOT NULL DEFAULT 'CAMPUS GALLERY',
      heading varchar(250) NOT NULL DEFAULT 'Moments from a vibrant school life',
      heading_highlight varchar(100) NOT NULL DEFAULT 'vibrant',
      description text NOT NULL DEFAULT 'Take a look at the people, places, and moments that make our campus special.',
      button_text varchar(100) NOT NULL DEFAULT 'Explore Gallery',
      button_link text NOT NULL DEFAULT '#gallery',
      secondary_button_text varchar(100) NOT NULL DEFAULT 'Plan a Visit',
      secondary_button_link text NOT NULL DEFAULT '#campus-visit',
      image_name varchar(255) NOT NULL DEFAULT '',
      image_url text NOT NULL DEFAULT '',
      branch_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.gallery_cards (
      id serial PRIMARY KEY,
      title varchar(200) NOT NULL,
      category varchar(120) NOT NULL,
      image_name varchar(255) NOT NULL DEFAULT '',
      image_url text NOT NULL DEFAULT '',
      sort_order integer NOT NULL CHECK (sort_order > 0),
      branch_id integer,
      corporate_card_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.contact_page_content (
      id serial PRIMARY KEY,
      subheading varchar(150) NOT NULL DEFAULT 'CONTACT US',
      heading varchar(250) NOT NULL DEFAULT 'Talk to the team and plan your campus visit',
      heading_highlight varchar(100) NOT NULL DEFAULT 'visit',
      description text NOT NULL DEFAULT 'Call, visit, or email our team for admission support.',
      button_text varchar(100) NOT NULL DEFAULT 'Enquire Now',
      button_link text NOT NULL DEFAULT '#admission-enquiry',
      secondary_button_text varchar(100) NOT NULL DEFAULT 'Plan Visit',
      secondary_button_link text NOT NULL DEFAULT '#campus-visit',
      image_name varchar(255) NOT NULL DEFAULT '',
      image_url text NOT NULL DEFAULT '',
      branch_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.contact_cards (
      id serial PRIMARY KEY,
      title varchar(200) NOT NULL,
      value text NOT NULL,
      description text NOT NULL DEFAULT '',
      link text NOT NULL DEFAULT '',
      sort_order integer NOT NULL CHECK (sort_order > 0),
      branch_id integer,
      corporate_card_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.statistics_section (
      id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      subheading varchar(100) NOT NULL DEFAULT 'ACHIEVEMENTS',
      heading varchar(200) NOT NULL DEFAULT 'A Legacy of Excellence',
      description text NOT NULL DEFAULT '',
      branch_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.statistics_cards (
      id serial PRIMARY KEY,
      icon varchar(30) NOT NULL DEFAULT 'trophy',
      value varchar(100) NOT NULL,
      suffix varchar(50) NOT NULL DEFAULT '',
      label varchar(200) NOT NULL,
      color varchar(7) NOT NULL DEFAULT '#164BE9' CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
      sort_order integer NOT NULL CHECK (sort_order > 0),
      branch_id integer,
      corporate_card_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.homepage_banners (
      id serial PRIMARY KEY,
      image_name varchar(255) NOT NULL DEFAULT '',
      image_url text NOT NULL DEFAULT '',
      eyebrow varchar(150) NOT NULL DEFAULT '',
      heading varchar(250) NOT NULL,
      subtext text NOT NULL DEFAULT '',
      button_text varchar(120) NOT NULL DEFAULT '',
      button_link text NOT NULL DEFAULT '',
      cms_page varchar(100) NOT NULL DEFAULT 'HOME',
      sort_order integer NOT NULL CHECK (sort_order > 0),
      active boolean NOT NULL DEFAULT true,
      quick_links jsonb NOT NULL DEFAULT '[]'::jsonb,
      branch_id integer,
      corporate_banner_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.about_sections (
      id serial PRIMARY KEY,
      section_key varchar(200) NOT NULL,
      eyebrow varchar(200) NOT NULL DEFAULT '',
      heading varchar(250) NOT NULL DEFAULT '',
      highlight varchar(200) NOT NULL DEFAULT '',
      description text NOT NULL DEFAULT '',
      body text NOT NULL DEFAULT '',
      vision varchar(200) NOT NULL DEFAULT '',
      values_label varchar(200) NOT NULL DEFAULT '',
      growth varchar(200) NOT NULL DEFAULT '',
      image_name varchar(255) NOT NULL DEFAULT '',
      image_url text NOT NULL DEFAULT '',
      bar_links jsonb NOT NULL DEFAULT '[]'::jsonb,
      sort_order integer NOT NULL DEFAULT 1 CHECK (sort_order > 0),
      branch_id integer,
      corporate_section_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.academics_sections (
      id serial PRIMARY KEY,
      section_key varchar(200) NOT NULL,
      eyebrow varchar(200) NOT NULL DEFAULT '',
      heading varchar(250) NOT NULL DEFAULT '',
      highlight varchar(200) NOT NULL DEFAULT '',
      description text NOT NULL DEFAULT '',
      body text NOT NULL DEFAULT '',
      image_name varchar(255) NOT NULL DEFAULT '',
      image_url text NOT NULL DEFAULT '',
      sort_order integer NOT NULL DEFAULT 1 CHECK (sort_order > 0),
      branch_id integer,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cms_managment.site_navigation (
      id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      links jsonb NOT NULL DEFAULT '[]'::jsonb,
      button_text varchar(120) NOT NULL DEFAULT 'Enquire Now',
      button_url text NOT NULL DEFAULT '#admission-enquiry',
      buttons jsonb NOT NULL DEFAULT '[]'::jsonb,
      social_links jsonb NOT NULL DEFAULT '[{"label":"FB","url":"https://facebook.com","order":1},{"label":"IG","url":"https://instagram.com","order":2},{"label":"TW","url":"https://x.com","order":3},{"label":"IN","url":"https://linkedin.com","order":4}]'::jsonb,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    ALTER TABLE cms_managment.site_navigation ADD COLUMN IF NOT EXISTS buttons jsonb NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE cms_managment.site_navigation ADD COLUMN IF NOT EXISTS social_links jsonb NOT NULL DEFAULT '[{"label":"FB","url":"https://facebook.com","order":1},{"label":"IG","url":"https://instagram.com","order":2},{"label":"TW","url":"https://x.com","order":3},{"label":"IN","url":"https://linkedin.com","order":4}]'::jsonb;
    INSERT INTO cms_managment.site_navigation (id, links, button_text, button_url, buttons)
    VALUES (1, '[{"label":"Home","url":"/"},{"label":"About Us","url":"/about-us"},{"label":"Academics","url":"/academics"},{"label":"Facilities","url":"/facilities"},{"label":"Admissions","url":"/admissions"},{"label":"Gallery","url":"/gallery"},{"label":"Contact Us","url":"/contact-us"}]'::jsonb, 'Enquire Now', '#admission-enquiry', '[{"text":"Enquire Now","url":"#admission-enquiry"}]'::jsonb)
    ON CONFLICT (id) DO NOTHING;
  `);

  await client.query(`
    ALTER TABLE cms_managment.stories_news_section DROP CONSTRAINT IF EXISTS stories_news_section_id_check;
    ALTER TABLE cms_managment.stories_news_section ALTER COLUMN id TYPE integer;
    ALTER TABLE cms_managment.admissions_cta_section DROP CONSTRAINT IF EXISTS admissions_cta_section_id_check;
    ALTER TABLE cms_managment.admissions_cta_section ALTER COLUMN id TYPE integer;
    ALTER TABLE cms_managment.statistics_section DROP CONSTRAINT IF EXISTS statistics_section_id_check;
    ALTER TABLE cms_managment.statistics_section ALTER COLUMN id TYPE integer;
    ALTER TABLE cms_managment.stories_news_section ADD COLUMN IF NOT EXISTS branch_id integer;
    ALTER TABLE cms_managment.parent_stories ADD COLUMN IF NOT EXISTS branch_id integer;
    ALTER TABLE cms_managment.parent_stories ADD COLUMN IF NOT EXISTS corporate_card_id integer;
    ALTER TABLE cms_managment.news_events ADD COLUMN IF NOT EXISTS branch_id integer;
    ALTER TABLE cms_managment.news_events ADD COLUMN IF NOT EXISTS corporate_card_id integer;
    ALTER TABLE cms_managment.admissions_cta_section ADD COLUMN IF NOT EXISTS branch_id integer;
    ALTER TABLE cms_managment.admissions_page_content ADD COLUMN IF NOT EXISTS branch_id integer;
    ALTER TABLE cms_managment.statistics_section ADD COLUMN IF NOT EXISTS branch_id integer;
    ALTER TABLE cms_managment.statistics_cards ADD COLUMN IF NOT EXISTS branch_id integer;
    ALTER TABLE cms_managment.statistics_cards ADD COLUMN IF NOT EXISTS corporate_card_id integer;
    CREATE UNIQUE INDEX IF NOT EXISTS stories_news_one_corporate_section ON cms_managment.stories_news_section ((1)) WHERE branch_id IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS stories_news_one_section_per_branch ON cms_managment.stories_news_section (branch_id) WHERE branch_id IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS admissions_cta_one_corporate_section ON cms_managment.admissions_cta_section ((1)) WHERE branch_id IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS admissions_cta_one_section_per_branch ON cms_managment.admissions_cta_section (branch_id) WHERE branch_id IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS admissions_page_one_corporate ON cms_managment.admissions_page_content ((1)) WHERE branch_id IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS admissions_page_one_per_branch ON cms_managment.admissions_page_content (branch_id) WHERE branch_id IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS statistics_one_corporate_section ON cms_managment.statistics_section ((1)) WHERE branch_id IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS statistics_one_section_per_branch ON cms_managment.statistics_section (branch_id) WHERE branch_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS parent_stories_branch_order ON cms_managment.parent_stories (branch_id, sort_order, id);
    CREATE INDEX IF NOT EXISTS news_events_branch_order ON cms_managment.news_events (branch_id, sort_order, id);
    CREATE INDEX IF NOT EXISTS statistics_cards_branch_order ON cms_managment.statistics_cards (branch_id, sort_order, id);
    CREATE INDEX IF NOT EXISTS homepage_banners_branch_order ON cms_managment.homepage_banners (branch_id, sort_order, id);
    CREATE UNIQUE INDEX IF NOT EXISTS about_sections_one_corporate_key ON cms_managment.about_sections (section_key) WHERE branch_id IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS about_sections_one_branch_key ON cms_managment.about_sections (branch_id, section_key) WHERE branch_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS about_sections_branch_order ON cms_managment.about_sections (branch_id, sort_order, id);
    CREATE UNIQUE INDEX IF NOT EXISTS academics_sections_one_corporate_key ON cms_managment.academics_sections (section_key) WHERE branch_id IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS academics_sections_one_branch_key ON cms_managment.academics_sections (branch_id, section_key) WHERE branch_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS academics_sections_branch_order ON cms_managment.academics_sections (branch_id, sort_order, id);
  `);

  await client.query(`
    ALTER TABLE cms_managment.why_choose_us_section
      ADD COLUMN IF NOT EXISTS branch_id integer;
    ALTER TABLE cms_managment.why_choose_us_section
      DROP CONSTRAINT IF EXISTS why_choose_us_section_id_check;
    ALTER TABLE cms_managment.why_choose_us_section
      ALTER COLUMN id TYPE integer;
    ALTER TABLE cms_managment.why_choose_us_cards
      ADD COLUMN IF NOT EXISTS branch_id integer;
    ALTER TABLE cms_managment.why_choose_us_cards
      ADD COLUMN IF NOT EXISTS corporate_card_id integer;

    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'why_choose_us_cards_corporate_card_fk'
          AND conrelid = 'cms_managment.why_choose_us_cards'::regclass
      ) THEN
        ALTER TABLE cms_managment.why_choose_us_cards
          ADD CONSTRAINT why_choose_us_cards_corporate_card_fk
          FOREIGN KEY (corporate_card_id)
          REFERENCES cms_managment.why_choose_us_cards(id)
          ON DELETE CASCADE;
      END IF;
    END $$;

    CREATE UNIQUE INDEX IF NOT EXISTS why_choose_us_one_corporate_section
      ON cms_managment.why_choose_us_section ((1))
      WHERE branch_id IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS why_choose_us_one_section_per_branch
      ON cms_managment.why_choose_us_section (branch_id)
      WHERE branch_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS why_choose_us_cards_branch_order
      ON cms_managment.why_choose_us_cards (branch_id, sort_order, id);
    CREATE UNIQUE INDEX IF NOT EXISTS why_choose_us_one_corporate_card_copy_per_branch
      ON cms_managment.why_choose_us_cards (branch_id, corporate_card_id)
      WHERE branch_id IS NOT NULL AND corporate_card_id IS NOT NULL;

    ALTER TABLE cms_managment.global_standards_section
      ADD COLUMN IF NOT EXISTS branch_id integer;
    ALTER TABLE cms_managment.global_standards_section
      DROP CONSTRAINT IF EXISTS global_standards_section_id_check;
    ALTER TABLE cms_managment.global_standards_section
      ALTER COLUMN id TYPE integer;
    CREATE SEQUENCE IF NOT EXISTS cms_managment.global_standards_section_id_seq;
    SELECT setval(
      'cms_managment.global_standards_section_id_seq',
      GREATEST(COALESCE((SELECT max(id) FROM cms_managment.global_standards_section), 0), 1),
      true
    );
    ALTER SEQUENCE cms_managment.global_standards_section_id_seq
      OWNED BY cms_managment.global_standards_section.id;
    ALTER TABLE cms_managment.global_standards_section
      ALTER COLUMN id SET DEFAULT nextval('cms_managment.global_standards_section_id_seq');
    ALTER TABLE cms_managment.global_standards_cards
      ADD COLUMN IF NOT EXISTS branch_id integer;
    ALTER TABLE cms_managment.global_standards_cards
      ADD COLUMN IF NOT EXISTS corporate_card_id integer;

    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'global_standards_cards_corporate_card_fk'
          AND conrelid = 'cms_managment.global_standards_cards'::regclass
      ) THEN
        ALTER TABLE cms_managment.global_standards_cards
          ADD CONSTRAINT global_standards_cards_corporate_card_fk
          FOREIGN KEY (corporate_card_id)
          REFERENCES cms_managment.global_standards_cards(id)
          ON DELETE CASCADE;
      END IF;
    END $$;

    CREATE UNIQUE INDEX IF NOT EXISTS global_standards_one_corporate_section
      ON cms_managment.global_standards_section ((1))
      WHERE branch_id IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS global_standards_one_section_per_branch
      ON cms_managment.global_standards_section (branch_id)
      WHERE branch_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS global_standards_cards_branch_order
      ON cms_managment.global_standards_cards (branch_id, sort_order, id);
    CREATE UNIQUE INDEX IF NOT EXISTS global_standards_one_corporate_card_copy_per_branch
      ON cms_managment.global_standards_cards (branch_id, corporate_card_id)
      WHERE branch_id IS NOT NULL AND corporate_card_id IS NOT NULL;

    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'facilities_cards_corporate_card_fk'
          AND conrelid = 'cms_managment.facilities_cards'::regclass
      ) THEN
        ALTER TABLE cms_managment.facilities_cards
          ADD CONSTRAINT facilities_cards_corporate_card_fk
          FOREIGN KEY (corporate_card_id)
          REFERENCES cms_managment.facilities_cards(id)
          ON DELETE CASCADE;
      END IF;
    END $$;

    CREATE UNIQUE INDEX IF NOT EXISTS facilities_one_corporate_section
      ON cms_managment.facilities_section ((1))
      WHERE branch_id IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS facilities_one_section_per_branch
      ON cms_managment.facilities_section (branch_id)
      WHERE branch_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS facilities_cards_branch_order
      ON cms_managment.facilities_cards (branch_id, sort_order, id);
    CREATE UNIQUE INDEX IF NOT EXISTS facilities_one_corporate_card_copy_per_branch
      ON cms_managment.facilities_cards (branch_id, corporate_card_id)
      WHERE branch_id IS NOT NULL AND corporate_card_id IS NOT NULL;

    CREATE UNIQUE INDEX IF NOT EXISTS gallery_one_corporate_section
      ON cms_managment.gallery_page_content ((1)) WHERE branch_id IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS gallery_one_section_per_branch
      ON cms_managment.gallery_page_content (branch_id) WHERE branch_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS gallery_cards_branch_order
      ON cms_managment.gallery_cards (branch_id, sort_order, id);
    CREATE UNIQUE INDEX IF NOT EXISTS gallery_one_corporate_card_copy_per_branch
      ON cms_managment.gallery_cards (branch_id, corporate_card_id)
      WHERE branch_id IS NOT NULL AND corporate_card_id IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS contact_one_corporate_section
      ON cms_managment.contact_page_content ((1)) WHERE branch_id IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS contact_one_section_per_branch
      ON cms_managment.contact_page_content (branch_id) WHERE branch_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS contact_cards_branch_order
      ON cms_managment.contact_cards (branch_id, sort_order, id);
    CREATE UNIQUE INDEX IF NOT EXISTS contact_one_corporate_card_copy_per_branch
      ON cms_managment.contact_cards (branch_id, corporate_card_id)
      WHERE branch_id IS NOT NULL AND corporate_card_id IS NOT NULL;
  `);

  await client.query(`
    UPDATE cms_managment.why_choose_us_cards AS branch_card
    SET corporate_card_id = (
      SELECT corporate_card.id
      FROM cms_managment.why_choose_us_cards AS corporate_card
      WHERE corporate_card.branch_id IS NULL
        AND corporate_card.sort_order = branch_card.sort_order
        AND corporate_card.created_at <= branch_card.created_at
      ORDER BY corporate_card.created_at DESC, corporate_card.id DESC
      LIMIT 1
    )
    FROM cms_managment.why_choose_us_section AS branch_section
    WHERE branch_card.branch_id = branch_section.branch_id
      AND branch_card.branch_id IS NOT NULL
      AND branch_card.corporate_card_id IS NULL
      AND branch_card.created_at = branch_section.updated_at
      AND EXISTS (
        SELECT 1
        FROM cms_managment.why_choose_us_cards AS corporate_card
        WHERE corporate_card.branch_id IS NULL
          AND corporate_card.sort_order = branch_card.sort_order
          AND corporate_card.created_at <= branch_card.created_at
      );

    DELETE FROM cms_managment.why_choose_us_cards AS branch_card
    USING cms_managment.why_choose_us_section AS branch_section
    WHERE branch_card.branch_id = branch_section.branch_id
      AND branch_card.branch_id IS NOT NULL
      AND branch_card.corporate_card_id IS NULL
      AND branch_card.created_at = branch_section.updated_at;

    UPDATE cms_managment.global_standards_cards AS branch_card
    SET corporate_card_id = (
      SELECT corporate_card.id
      FROM cms_managment.global_standards_cards AS corporate_card
      WHERE corporate_card.branch_id IS NULL
        AND corporate_card.sort_order = branch_card.sort_order
        AND corporate_card.created_at <= branch_card.created_at
      ORDER BY corporate_card.created_at DESC, corporate_card.id DESC
      LIMIT 1
    )
    FROM cms_managment.global_standards_section AS branch_section
    WHERE branch_card.branch_id = branch_section.branch_id
      AND branch_card.branch_id IS NOT NULL
      AND branch_card.corporate_card_id IS NULL
      AND branch_card.created_at = branch_section.updated_at
      AND EXISTS (
        SELECT 1
        FROM cms_managment.global_standards_cards AS corporate_card
        WHERE corporate_card.branch_id IS NULL
          AND corporate_card.sort_order = branch_card.sort_order
          AND corporate_card.created_at <= branch_card.created_at
      );

    DELETE FROM cms_managment.global_standards_cards AS branch_card
    USING cms_managment.global_standards_section AS branch_section
    WHERE branch_card.branch_id = branch_section.branch_id
      AND branch_card.branch_id IS NOT NULL
      AND branch_card.corporate_card_id IS NULL
      AND branch_card.created_at = branch_section.updated_at;
  `);

  await client.query(`
    INSERT INTO cms_managment.why_choose_us_section (id, eyebrow, heading)
    VALUES (1, 'WHY PARENTS', 'CHOOSE US')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO cms_managment.why_choose_us_cards
      (title, description, sort_order, color)
    SELECT seed.title, seed.description, seed.sort_order, seed.color
    FROM (VALUES
      ('Academic Excellence', 'Curriculum designed for global standards', 1, '#1F55F5'),
      ('Vibrant Campus Life', 'Nurturing talent beyond the classroom', 2, '#FF5D4D'),
      ('Sports Arena', 'World class facilities for champions', 3, '#A348F2'),
      ('Global Learning', 'Global exposure with international mindset', 4, '#305DB7'),
      ('Smart Classes', 'Smart classrooms for smarter learning', 5, '#F8BE13'),
      ('Holistic Development', 'Mental and physical well-being', 6, '#FF6252')
    ) AS seed(title, description, sort_order, color)
    WHERE NOT EXISTS (
      SELECT 1 FROM cms_managment.why_choose_us_cards
    );

    INSERT INTO cms_managment.global_standards_section
      (id, subheading, heading, description)
    VALUES (
      1,
      'WORLD CLASS',
      'Global Standards of',
      'We blend international pedagogies with advanced technological infrastructure to provide a truly global learning experience.'
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO cms_managment.global_standards_cards
      (title, description, sort_order)
    SELECT seed.title, seed.description, seed.sort_order
    FROM (VALUES
      ('International Curriculum', 'Benchmarked against the best educational systems worldwide, fostering global competitiveness.', 1),
      ('Innovative Pedagogy', 'Moving beyond rote learning to foster critical thinking and practical application.', 2),
      ('Safe & Secure Campus', 'State-of-the-art security measures ensure a safe environment for every student.', 3),
      ('Tech-Enabled Classrooms', 'Smart boards, digital libraries, and AI-enabled learning tools prepare students for tomorrow.', 4)
    ) AS seed(title, description, sort_order)
    WHERE NOT EXISTS (
      SELECT 1 FROM cms_managment.global_standards_cards
    );

    INSERT INTO cms_managment.facilities_section
      (eyebrow, heading, heading_highlight, description, button_text, button_link, branch_id)
    SELECT
      'WORLD CLASS FACILITIES',
      'Spaces Built For',
      'Comfort And Growth',
      'Modern spaces that support learning, wellbeing, and student life.',
      'Explore All Facilities',
      '#facilities',
      NULL
    WHERE NOT EXISTS (
      SELECT 1 FROM cms_managment.facilities_section WHERE branch_id IS NULL
    );

    INSERT INTO cms_managment.gallery_page_content (subheading,heading,heading_highlight,description,
      button_text,button_link,secondary_button_text,secondary_button_link,branch_id)
    SELECT 'CAMPUS GALLERY','Moments from a vibrant school life','vibrant',
      'Take a look at the people, places, and moments that make our campus special.',
      'Explore Gallery','#gallery','Plan a Visit','#campus-visit',NULL
    WHERE NOT EXISTS (SELECT 1 FROM cms_managment.gallery_page_content WHERE branch_id IS NULL);

    INSERT INTO cms_managment.contact_page_content (subheading,heading,heading_highlight,description,
      button_text,button_link,secondary_button_text,secondary_button_link,branch_id)
    SELECT 'CONTACT US','Talk to the team and plan your campus visit','visit',
      'Call, visit, or email our team for admission support.','Enquire Now','#admission-enquiry',
      'Plan Visit','#campus-visit',NULL
    WHERE NOT EXISTS (SELECT 1 FROM cms_managment.contact_page_content WHERE branch_id IS NULL);

    INSERT INTO cms_managment.contact_cards (title,value,description,link,sort_order,branch_id)
    SELECT seed.title,seed.value,seed.description,seed.link,seed.sort_order,NULL
    FROM (VALUES
      ('Call Admissions','+91 40 2355 2555 / 56','Speak with our admissions team.','tel:+914023552555',1),
      ('Campus Address','# 8-2-293/82/A, Road No. 36, Jubilee Hills, Hyderabad','Visit the Sri Chaitanya School admissions desk.','',2),
      ('Email Support','info@srichaitanya.net','Send your questions to our support team.','mailto:info@srichaitanya.net',3),
      ('Visit Guidance','Campus visits by appointment','Book a campus walk-through and meet the counselling team.','#campus-visit',4)
    ) AS seed(title,value,description,link,sort_order)
    WHERE NOT EXISTS (SELECT 1 FROM cms_managment.contact_cards WHERE branch_id IS NULL);

    INSERT INTO cms_managment.facilities_cards
      (title, description, sort_order)
    SELECT seed.title, seed.description, seed.sort_order
    FROM (VALUES
      ('Advanced Laboratories', 'State-of-the-art equipment for physics, chemistry, and biology.', 1),
      ('Sports Complex', 'Dedicated spaces and facilities for sports, fitness, and team activities.', 2),
      ('Digital Library', 'A rich collection of books and digital learning resources.', 3),
      ('Premium Hostels', 'Comfortable, supervised accommodation for students.', 4),
      ('Safe Transport', 'Reliable transportation with student safety as a priority.', 5)
    ) AS seed(title, description, sort_order)
    WHERE NOT EXISTS (
      SELECT 1 FROM cms_managment.facilities_cards WHERE branch_id IS NULL
    );

    INSERT INTO cms_managment.stories_news_section (id)
    VALUES (1)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO cms_managment.admissions_cta_section (id, description)
    VALUES (1, 'Admissions Open for Academic Year 2024-25. Join a community dedicated to academic excellence and holistic growth.')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO cms_managment.admissions_page_content (id)
    VALUES (1)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO cms_managment.statistics_section (id, description)
    VALUES (1, 'Decades of commitment to shaping brilliant minds and achieving extraordinary outcomes globally.')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO cms_managment.statistics_cards (icon, value, suffix, label, color, sort_order)
    SELECT seed.icon, seed.value, seed.suffix, seed.label, seed.color, seed.sort_order
    FROM (VALUES
      ('trophy', '25', '+', 'Years of Experience', '#164BE9', 1),
      ('people', '150', 'k+', 'Successful Alumni', '#EFB400', 2),
      ('cap', '100', '%', 'Academic Success Rate', '#08B982', 3)
    ) AS seed(icon, value, suffix, label, color, sort_order)
    WHERE NOT EXISTS (SELECT 1 FROM cms_managment.statistics_cards);

    INSERT INTO cms_managment.homepage_banners
      (eyebrow, heading, subtext, cms_page, sort_order, quick_links)
    SELECT 'STUDENT LIFE', 'Learn, grow and belong', 'A supportive school community where students discover their strengths and make every day count.', 'HOME', 1,
      '[{"label":"Academics","url":"#academics","icon":"book","color":"#56b4ff"},{"label":"Innovation & Labs","url":"#innovation-labs","icon":"flask","color":"#b98aff"},{"label":"Sports","url":"#sports","icon":"sports","color":"#ffb84d"},{"label":"Co-curriculars","url":"#co-curriculars","icon":"shield","color":"#54e3c1"},{"label":"Campus Life","url":"#campus-life","icon":"building","color":"#ff729e"}]'::jsonb
    WHERE NOT EXISTS (SELECT 1 FROM cms_managment.homepage_banners WHERE branch_id IS NULL);

    INSERT INTO cms_managment.about_sections (section_key, eyebrow, heading, highlight, description, body, vision, values_label, growth, bar_links, sort_order)
    SELECT seed.section_key, seed.eyebrow, seed.heading, seed.highlight, seed.description, seed.body, seed.vision, seed.values_label, seed.growth, seed.bar_links::jsonb, seed.sort_order
    FROM (VALUES
      ('Banner', 'ABOUT SRI CHAITANYA', 'ABOUT', 'US', 'A future-ready academic ecosystem built on vision, discipline, leadership, and opportunity.', '', 'Vision', 'Values', 'Growth', '[{"label":"WHO WE ARE","url":"#who-we-are"},{"label":"VISION & MISSION","url":"#vision-mission"},{"label":"MANAGEMENT","url":"#management"},{"label":"OUR JOURNEY","url":"#our-journey"},{"label":"DIVERSITY","url":"#diversity"}]', 1),
      ('Who We Are', 'WHO WE ARE', 'A legacy of learning', '', 'Learn about Sri Chaitanya and the people who make our school community special.', 'Add the Who We Are content here.', '', '', '', '[]', 2),
      ('Vision & Mission', 'OUR PURPOSE', 'Vision & Mission', '', 'Share the vision and mission that guide our school.', 'Add your vision and mission details here.', '', '', '', '[]', 3),
      ('Management', 'LEADERSHIP', 'Our Management', '', 'Meet the leadership team guiding Sri Chaitanya Schools.', 'Add management information here.', '', '', '', '[]', 4),
      ('Our Journey', 'OUR JOURNEY', 'A journey of excellence', '', 'Share the milestones that have shaped the school over the years.', 'Add your school history and milestones here.', '', '', '', '[]', 5),
      ('Diversity', 'OUR COMMUNITY', 'Diversity & inclusion', '', 'Celebrate the backgrounds and perspectives that make our community stronger.', 'Add diversity and inclusion content here.', '', '', '', '[]', 6)
    ) AS seed(section_key, eyebrow, heading, highlight, description, body, vision, values_label, growth, bar_links, sort_order)
    WHERE NOT EXISTS (SELECT 1 FROM cms_managment.about_sections WHERE branch_id IS NULL);

    INSERT INTO cms_managment.academics_sections (section_key, eyebrow, heading, highlight, description, body, sort_order)
    SELECT seed.section_key, seed.eyebrow, seed.heading, seed.highlight, seed.description, seed.body, seed.sort_order
    FROM (VALUES
      ('Academics Banner', 'ACADEMICS', 'LEARNING FOR', 'EVERY STAGE', 'Strong fundamentals in primary education and a career-oriented high school pathway.', 'Primary | Concepts | IIT + NEET', 1),
      ('Primary Education', 'PRIMARY EDUCATION', 'Strong Foundations For Young Learners', '', 'Our primary curriculum forms the first stage of formal schooling, where children are introduced to literacy, numeracy, environmental studies, communication, and social confidence.', 'PHILOSOPHY: A refined personality is a result of proper grooming. At Sri Chaitanya, we look to inculcate the best moral values and social etiquette.\nCURRICULUM: A skills and activities based approach forms the backbone of our teaching methodology.\nOBJECTIVES: To make learning fun and develop knowledge and skills in stages.', 2),
      ('High School Education', 'HIGH SCHOOL EDUCATION', 'Career-Oriented Academic Preparation', '', 'Our high school curriculum helps students develop a professional outlook through focused academics, competitive exam orientation, and structured preparation for future pathways.', 'PHILOSOPHY: Every child has innate capabilities that help them shine.\nCURRICULUM: Integrates Maths, Physics, Chemistry and Biology for entrance exam preparation.\nOBJECTIVES: Prepare students for future academic pathways.', 3)
    ) AS seed(section_key, eyebrow, heading, highlight, description, body, sort_order)
    WHERE NOT EXISTS (SELECT 1 FROM cms_managment.academics_sections WHERE branch_id IS NULL);

    INSERT INTO cms_managment.parent_stories (quote, author, link, stars, sort_order)
    SELECT seed.quote, seed.author, seed.link, seed.stars, seed.sort_order
    FROM (VALUES
      ('The best decision for my child''s future.', 'Priya Sharma', '#parent-story-1', 5, 1),
      ('Amazing faculty and environment.', 'Rajesh Kumar', '#parent-story-2', 5, 2),
      ('Happy with my child''s development.', 'Anita Desai', '#parent-story-3', 5, 3)
    ) AS seed(quote, author, link, stars, sort_order)
    WHERE NOT EXISTS (SELECT 1 FROM cms_managment.parent_stories);

    INSERT INTO cms_managment.news_events (title, event_date, description, link, sort_order)
    SELECT seed.title, seed.event_date, seed.description, seed.link, seed.sort_order
    FROM (VALUES
      ('Annual Day Celebration 2024', '15 May 2024', 'A spectacular celebration of talent, creativity and excellence.', '#annual-day', 1),
      ('Science Exhibition 2024', '10 May 2024', 'Students showcase creative science projects and discoveries.', '#science-exhibition', 2),
      ('Sports Meet 2024', '05 May 2024', 'A celebration of teamwork, sportsmanship, and achievement.', '#sports-meet', 3),
      ('Education Summit 2024', '28 April 2024', 'Educators and students come together to explore new ideas.', '#education-summit', 4)
    ) AS seed(title, event_date, description, link, sort_order)
    WHERE NOT EXISTS (SELECT 1 FROM cms_managment.news_events);
  `);

  const result = await client.query(
    `SELECT namespace.nspname AS schema, role.rolname AS owner
     FROM pg_namespace AS namespace
     JOIN pg_roles AS role ON role.oid = namespace.nspowner
     WHERE namespace.nspname = $1`,
    ["cms_managment"],
  );

  const cardCount = await client.query(
    "SELECT count(*)::integer AS count FROM cms_managment.why_choose_us_cards",
  );
  const globalStandardsCardCount = await client.query(
    "SELECT count(*)::integer AS count FROM cms_managment.global_standards_cards",
  );
  const facilitiesCardCount = await client.query(
    "SELECT count(*)::integer AS count FROM cms_managment.facilities_cards",
  );

  console.log({
    ...result.rows[0],
    whyChooseUsCards: cardCount.rows[0].count,
    globalStandardsCards: globalStandardsCardCount.rows[0].count,
    facilitiesCards: facilitiesCardCount.rows[0].count,
  });
} finally {
  await client.end();
}
