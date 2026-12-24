-- DRAFT greenfield Ultredex bootstrap (generated 2026-11-08 13:13 EST from local udx_next2_20261104). NOT APPLIED TO NEON. Needs review in ultredex/ultredex.
-- No PostGIS: points as integer lon/lat (deg x 1e5, like dex.postal_code); box2d as integer bbox_xmin/ymin/xmax/ymax (deg x 1e5). No elect.*, no change log.
CREATE SCHEMA IF NOT EXISTS dex;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE TYPE dex.alias_kind AS ENUM ('abbr', 'alt', 'historic', 'postal', 'merged_id', 'former_qid', 'local');
CREATE TYPE dex.area_role AS ENUM ('primary', 'coextensive', 'also_cousub', 'independent_city_county_equivalent', 'consolidated_city_county', 'consolidated_town_city', 'federal_district_city', 'jurisdiction', 'service_area', 'seat_district', 'contains', 'part_of');
CREATE TYPE dex.image_role AS ENUM ('seal', 'flag', 'logo', 'photo', 'icon');
CREATE TYPE dex.loc_role AS ENUM ('hq_in', 'establishment_at', 'office', 'mailing', 'seat');
CREATE TYPE dex.org_label AS ENUM ('incorporated', 'sovereign', 'unincorporated');
CREATE TYPE dex.rel_method AS ENUM ('sourced', 'overlay', 'point_in_polygon', 'manual');
CREATE TYPE dex.relation_t AS ENUM ('parent_org', 'owned_by', 'subsidiary_of', 'brand_of', 'member_of', 'parent', 'in_county', 'area', 'predecessor', 'consolidated_with', 'operates', 'county_seat');
CREATE OR REPLACE FUNCTION dex.org_id_check()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$ begin
  if exists (select 1 from dex.kind k where k.kid=new.kid and k.kind in ('company','brand','nonprofit','organization','fund','institution'))
     and new.entity_id !~ '^(wikidata:Q[0-9]+|usd:[0-9a-f-]{36}|ipeds:[0-9]{6}|lei:[0-9A-Z]{20})$' then
    raise exception 'org %: company-like kinds need a wikidata:/usd:/ipeds:/lei: id', new.entity_id; end if;
  return new; end $function$
;
--
-- PostgreSQL database dump
--


-- Dumped from database version 18.6
-- Dumped by pg_dump version 18.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: admin1_fips; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.admin1_fips (
    admin1 text NOT NULL,
    state_fips character(2) NOT NULL
);


--
-- Name: country; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.country (
    iso2 character(2) NOT NULL,
    iso3 character(3),
    name text NOT NULL,
    sovereign_iso2 character(2),
    wikidata_q integer,
    fh_status text,
    fh_edition smallint,
    in_coverage boolean DEFAULT false NOT NULL,
    historic boolean DEFAULT false NOT NULL,
    CONSTRAINT country_iso2_check CHECK ((iso2 ~ '^[a-z]{2}$'::text))
);


--
-- Name: dataset; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.dataset (
    dataset_version integer NOT NULL,
    built_at timestamp with time zone DEFAULT now() NOT NULL,
    sha256 text,
    phase smallint DEFAULT 1 NOT NULL,
    coverage_id text,
    verified_lists text[] DEFAULT '{}'::text[] NOT NULL
);


--
-- Name: flagset; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.flagset (
    fs smallint NOT NULL,
    flags text[] NOT NULL
);


--
-- Name: flagset_fs_seq; Type: SEQUENCE; Schema: dex; Owner: -
--

ALTER TABLE dex.flagset ALTER COLUMN fs ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.flagset_fs_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: geo_plan; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.geo_plan (
    plan_id smallint NOT NULL,
    slug text NOT NULL,
    unit_type text NOT NULL,
    country character(2) NOT NULL,
    admin1 text,
    vintage_year smallint NOT NULL,
    congress smallint,
    is_current boolean DEFAULT false NOT NULL,
    legacy_slug text,
    tiles_url text,
    source_id text
);


--
-- Name: geo_plan_plan_id_seq; Type: SEQUENCE; Schema: dex; Owner: -
--

ALTER TABLE dex.geo_plan ALTER COLUMN plan_id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.geo_plan_plan_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: geo_unit; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.geo_unit (
    unit_id integer NOT NULL,
    plan_id smallint NOT NULL,
    unit_key text NOT NULL,
    name text NOT NULL,
    country character(2) NOT NULL,
    admin1 text,
    parent_unit_id integer,
    area_m2 double precision,
    label_lon integer,
    label_lat integer,
    bbox_xmin integer,
    bbox_ymin integer,
    bbox_xmax integer,
    bbox_ymax integer,
    has_geom boolean DEFAULT false NOT NULL
);


--
-- Name: geo_unit_type; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.geo_unit_type (
    unit_type text NOT NULL,
    category text NOT NULL,
    label text NOT NULL
);


--
-- Name: geo_unit_unit_id_seq; Type: SEQUENCE; Schema: dex; Owner: -
--

ALTER TABLE dex.geo_unit ALTER COLUMN unit_id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.geo_unit_unit_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: person; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.person (
    pid integer NOT NULL,
    person_id text NOT NULL,
    name text NOT NULL,
    given_name text,
    middle_name text,
    family_name text,
    suffix text,
    nickname text,
    country character(2) DEFAULT 'us'::bpchar NOT NULL,
    wikidata_q integer,
    website text,
    thumb_image_id integer,
    valid_from date,
    valid_to date,
    flags text[],
    source_id text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT person_website_check CHECK (((website IS NULL) OR (website ~* '^https?://'::text)))
);


--
-- Name: person_role; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.person_role (
    role_id integer NOT NULL,
    pid integer NOT NULL,
    role_type text NOT NULL,
    office text,
    org_nid integer,
    unit_id integer,
    state_fips character(2),
    party text,
    cycle smallint,
    status text,
    incumbent_challenge text,
    website text,
    valid_from date,
    valid_to date,
    source_id text,
    CONSTRAINT person_role_role_type_check CHECK ((role_type = ANY (ARRAY['candidacy'::text, 'office_term'::text, 'affiliation'::text])))
);


--
-- Name: id_scheme; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.id_scheme (
    scheme text NOT NULL,
    label text NOT NULL,
    pattern text,
    url_template text,
    sch smallint NOT NULL
);


--
-- Name: id_scheme_sch_seq; Type: SEQUENCE; Schema: dex; Owner: -
--

ALTER TABLE dex.id_scheme ALTER COLUMN sch ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.id_scheme_sch_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: image; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.image (
    image_id integer NOT NULL,
    nid integer,
    pid integer,
    role dex.image_role NOT NULL,
    url text,
    file text,
    license_id text,
    license_raw text,
    attribution text,
    source_url text,
    sha256 text,
    public boolean DEFAULT true NOT NULL,
    is_trademark boolean DEFAULT false NOT NULL,
    retrieved_at date,
    CONSTRAINT image_check CHECK (((nid IS NULL) <> (pid IS NULL))),
    CONSTRAINT image_check1 CHECK (((public = false) OR (license_id IS DISTINCT FROM 'fair-use'::text)))
);


--
-- Name: image_image_id_seq; Type: SEQUENCE; Schema: dex; Owner: -
--

ALTER TABLE dex.image ALTER COLUMN image_id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.image_image_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: kind; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.kind (
    kind text NOT NULL,
    family text NOT NULL,
    label text NOT NULL,
    id_prefix text,
    kid smallint NOT NULL,
    CONSTRAINT kind_family_check CHECK ((family = ANY (ARRAY['government'::text, 'institution'::text, 'company'::text, 'place'::text, 'other'::text])))
);


--
-- Name: kind_kid_seq; Type: SEQUENCE; Schema: dex; Owner: -
--

ALTER TABLE dex.kind ALTER COLUMN kid ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.kind_kid_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: license; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.license (
    license_id text NOT NULL,
    name text NOT NULL,
    url text,
    commercial_ok boolean DEFAULT true NOT NULL,
    attribution_required boolean DEFAULT false NOT NULL,
    share_alike boolean DEFAULT false NOT NULL
);


--
-- Name: org; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.org (
    nid integer NOT NULL,
    entity_id text NOT NULL,
    name text NOT NULL,
    brand_name boolean DEFAULT false NOT NULL,
    country character(2) NOT NULL,
    admin1 text,
    parent_nid integer,
    wikidata_q integer,
    iso_3166_2 text,
    code text,
    website text,
    thumb_image_id integer,
    description text,
    valid_from date,
    valid_to date,
    meta jsonb,
    n_points integer,
    n_areas smallint,
    map_bbox_xmin integer,
    map_bbox_ymin integer,
    map_bbox_xmax integer,
    map_bbox_ymax integer,
    kid smallint NOT NULL,
    src smallint NOT NULL,
    label dex.org_label,
    cid smallint,
    fs smallint,
    csch smallint,
    cog_pid6 text,
    CONSTRAINT org_check CHECK (((valid_to IS NULL) OR (valid_from IS NULL) OR (valid_to >= valid_from))),
    CONSTRAINT org_code_check CHECK (((code IS NULL) OR (csch IS NOT NULL))),
    CONSTRAINT org_name_check CHECK ((length(btrim(name)) >= 1)),
    CONSTRAINT org_website_check CHECK (((website IS NULL) OR (website ~* '^https?://'::text)))
);


--
-- Name: org_alias; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.org_alias (
    nid integer NOT NULL,
    alias text NOT NULL,
    kind dex.alias_kind DEFAULT 'alt'::dex.alias_kind NOT NULL,
    lang text,
    src smallint
);


--
-- Name: org_area; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.org_area (
    nid integer NOT NULL,
    unit_id integer NOT NULL,
    role dex.area_role NOT NULL,
    src smallint NOT NULL,
    unit_in_org_bp smallint,
    org_in_unit_bp smallint,
    CONSTRAINT org_area_bp CHECK ((((unit_in_org_bp >= 0) AND (unit_in_org_bp <= 10000)) AND ((org_in_unit_bp >= 0) AND (org_in_unit_bp <= 10000))))
);


--
-- Name: org_class; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.org_class (
    cid smallint NOT NULL,
    level text,
    gov_status text,
    gov_type text,
    CONSTRAINT org_class_gov_status_check CHECK ((gov_status = ANY (ARRAY['government'::text, 'area_only'::text, 'dependent'::text, 'administrative'::text, 'unknown'::text])))
);


--
-- Name: org_class_cid_seq; Type: SEQUENCE; Schema: dex; Owner: -
--

ALTER TABLE dex.org_class ALTER COLUMN cid ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.org_class_cid_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: org_ident; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.org_ident (
    value text NOT NULL,
    nid integer NOT NULL,
    sch smallint NOT NULL
);


--
-- Name: org_location; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.org_location (
    loc_id integer NOT NULL,
    location_key text NOT NULL,
    nid integer NOT NULL,
    role dex.loc_role NOT NULL,
    name text,
    address text,
    lon integer NOT NULL,
    lat integer NOT NULL,
    country character(2) NOT NULL,
    county_geoid character(5),
    retrieved_at date,
    retracted boolean DEFAULT false NOT NULL,
    src smallint NOT NULL
);


--
-- Name: org_location_loc_id_seq; Type: SEQUENCE; Schema: dex; Owner: -
--

ALTER TABLE dex.org_location ALTER COLUMN loc_id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.org_location_loc_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: org_nid_seq; Type: SEQUENCE; Schema: dex; Owner: -
--

ALTER TABLE dex.org ALTER COLUMN nid ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.org_nid_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: org_relation; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.org_relation (
    child_nid integer NOT NULL,
    parent_nid integer NOT NULL,
    relation dex.relation_t NOT NULL,
    ownership_pct numeric(5,2),
    method dex.rel_method,
    src smallint,
    CONSTRAINT org_relation_check CHECK ((child_nid <> parent_nid))
);


--
-- Name: source; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.source (
    source_id text NOT NULL,
    title text,
    publisher text,
    url text,
    retrieved_at date,
    license_id text,
    sha256 text,
    notes text,
    sid smallint NOT NULL,
    v3_origin text
);


--
-- Name: person_ident; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.person_ident (
    scheme text NOT NULL,
    value text NOT NULL,
    pid integer NOT NULL
);


--
-- Name: person_pid_seq; Type: SEQUENCE; Schema: dex; Owner: -
--

ALTER TABLE dex.person ALTER COLUMN pid ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.person_pid_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: person_role_role_id_seq; Type: SEQUENCE; Schema: dex; Owner: -
--

ALTER TABLE dex.person_role ALTER COLUMN role_id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.person_role_role_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: redirect; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.redirect (
    old_id text NOT NULL,
    new_id text NOT NULL,
    at date DEFAULT CURRENT_DATE NOT NULL,
    reason text
);


--
-- Name: setting; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.setting (
    key text NOT NULL,
    value jsonb NOT NULL
);


--
-- Name: source_sid_seq; Type: SEQUENCE; Schema: dex; Owner: -
--

ALTER TABLE dex.source ALTER COLUMN sid ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.source_sid_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: topic; Type: TABLE; Schema: dex; Owner: -
--

CREATE TABLE dex.topic (
    topic_id smallint NOT NULL,
    slug text NOT NULL,
    parent_id smallint,
    label text NOT NULL,
    sort smallint,
    isic text,
    naics text,
    ntee text,
    wikidata_q integer
);


--
-- Name: topic_topic_id_seq; Type: SEQUENCE; Schema: dex; Owner: -
--

ALTER TABLE dex.topic ALTER COLUMN topic_id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.topic_topic_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: admin1_fips admin1_fips_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.admin1_fips
    ADD CONSTRAINT admin1_fips_pkey PRIMARY KEY (admin1) WITH (fillfactor='100');


--
-- Name: admin1_fips admin1_fips_state_fips_key; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.admin1_fips
    ADD CONSTRAINT admin1_fips_state_fips_key UNIQUE (state_fips) WITH (fillfactor='100');


--
-- Name: country country_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.country
    ADD CONSTRAINT country_pkey PRIMARY KEY (iso2) WITH (fillfactor='100');


--
-- Name: dataset dataset_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.dataset
    ADD CONSTRAINT dataset_pkey PRIMARY KEY (dataset_version) WITH (fillfactor='100');


--
-- Name: flagset flagset_flags_key; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.flagset
    ADD CONSTRAINT flagset_flags_key UNIQUE (flags) WITH (fillfactor='100');


--
-- Name: flagset flagset_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.flagset
    ADD CONSTRAINT flagset_pkey PRIMARY KEY (fs) WITH (fillfactor='100');


--
-- Name: geo_plan geo_plan_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.geo_plan
    ADD CONSTRAINT geo_plan_pkey PRIMARY KEY (plan_id) WITH (fillfactor='100');


--
-- Name: geo_plan geo_plan_slug_key; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.geo_plan
    ADD CONSTRAINT geo_plan_slug_key UNIQUE (slug) WITH (fillfactor='100');


--
-- Name: geo_unit geo_unit_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.geo_unit
    ADD CONSTRAINT geo_unit_pkey PRIMARY KEY (unit_id) WITH (fillfactor='100');


--
-- Name: geo_unit geo_unit_plan_id_unit_key_key; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.geo_unit
    ADD CONSTRAINT geo_unit_plan_id_unit_key_key UNIQUE (plan_id, unit_key) WITH (fillfactor='100');


--
-- Name: geo_unit_type geo_unit_type_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.geo_unit_type
    ADD CONSTRAINT geo_unit_type_pkey PRIMARY KEY (unit_type) WITH (fillfactor='100');


--
-- Name: id_scheme id_scheme_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.id_scheme
    ADD CONSTRAINT id_scheme_pkey PRIMARY KEY (scheme) WITH (fillfactor='100');


--
-- Name: id_scheme id_scheme_sch_key; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.id_scheme
    ADD CONSTRAINT id_scheme_sch_key UNIQUE (sch) WITH (fillfactor='100');


--
-- Name: image image_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.image
    ADD CONSTRAINT image_pkey PRIMARY KEY (image_id) WITH (fillfactor='100');


--
-- Name: kind kind_kid_key; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.kind
    ADD CONSTRAINT kind_kid_key UNIQUE (kid) WITH (fillfactor='100');


--
-- Name: kind kind_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.kind
    ADD CONSTRAINT kind_pkey PRIMARY KEY (kind) WITH (fillfactor='100');


--
-- Name: license license_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.license
    ADD CONSTRAINT license_pkey PRIMARY KEY (license_id) WITH (fillfactor='100');


--
-- Name: org_alias org_alias_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_alias
    ADD CONSTRAINT org_alias_pkey PRIMARY KEY (nid, alias) WITH (fillfactor='100');


--
-- Name: org_area org_area_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_area
    ADD CONSTRAINT org_area_pkey PRIMARY KEY (nid, unit_id, role) WITH (fillfactor='100');


--
-- Name: org_class org_class_level_gov_status_gov_type_key; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_class
    ADD CONSTRAINT org_class_level_gov_status_gov_type_key UNIQUE NULLS NOT DISTINCT (level, gov_status, gov_type) WITH (fillfactor='100');


--
-- Name: org_class org_class_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_class
    ADD CONSTRAINT org_class_pkey PRIMARY KEY (cid) WITH (fillfactor='100');


--
-- Name: org org_entity_id_key; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org
    ADD CONSTRAINT org_entity_id_key UNIQUE (entity_id) WITH (fillfactor='100');


--
-- Name: org_ident org_ident_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_ident
    ADD CONSTRAINT org_ident_pkey PRIMARY KEY (sch, value) WITH (fillfactor='100');


--
-- Name: org_location org_location_location_key_key; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_location
    ADD CONSTRAINT org_location_location_key_key UNIQUE (location_key) WITH (fillfactor='100');


--
-- Name: org_location org_location_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_location
    ADD CONSTRAINT org_location_pkey PRIMARY KEY (loc_id) WITH (fillfactor='100');


--
-- Name: org org_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org
    ADD CONSTRAINT org_pkey PRIMARY KEY (nid) WITH (fillfactor='100');


--
-- Name: org_relation org_relation_key; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_relation
    ADD CONSTRAINT org_relation_key UNIQUE (parent_nid, child_nid, relation) WITH (fillfactor='100');


--
-- Name: person_ident person_ident_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.person_ident
    ADD CONSTRAINT person_ident_pkey PRIMARY KEY (scheme, value) WITH (fillfactor='100');


--
-- Name: person person_person_id_key; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.person
    ADD CONSTRAINT person_person_id_key UNIQUE (person_id) WITH (fillfactor='100');


--
-- Name: person person_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.person
    ADD CONSTRAINT person_pkey PRIMARY KEY (pid) WITH (fillfactor='100');


--
-- Name: person_role person_role_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.person_role
    ADD CONSTRAINT person_role_pkey PRIMARY KEY (role_id) WITH (fillfactor='100');


--
-- Name: person person_wikidata_q_key; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.person
    ADD CONSTRAINT person_wikidata_q_key UNIQUE (wikidata_q) WITH (fillfactor='100');


--
-- Name: redirect redirect_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.redirect
    ADD CONSTRAINT redirect_pkey PRIMARY KEY (old_id) WITH (fillfactor='100');


--
-- Name: setting setting_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.setting
    ADD CONSTRAINT setting_pkey PRIMARY KEY (key) WITH (fillfactor='100');


--
-- Name: source source_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.source
    ADD CONSTRAINT source_pkey PRIMARY KEY (source_id) WITH (fillfactor='100');


--
-- Name: source source_sid_key; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.source
    ADD CONSTRAINT source_sid_key UNIQUE (sid) WITH (fillfactor='100');


--
-- Name: topic topic_pkey; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.topic
    ADD CONSTRAINT topic_pkey PRIMARY KEY (topic_id) WITH (fillfactor='100');


--
-- Name: topic topic_slug_key; Type: CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.topic
    ADD CONSTRAINT topic_slug_key UNIQUE (slug) WITH (fillfactor='100');


--
-- Name: geo_plan_one_current; Type: INDEX; Schema: dex; Owner: -
--

CREATE UNIQUE INDEX geo_plan_one_current ON dex.geo_plan USING btree (unit_type, country, COALESCE(admin1, ''::text)) WITH (fillfactor='100') WHERE is_current;


--
-- Name: image_nid; Type: INDEX; Schema: dex; Owner: -
--

CREATE INDEX image_nid ON dex.image USING btree (nid) WITH (fillfactor='100');


--
-- Name: image_pid; Type: INDEX; Schema: dex; Owner: -
--

CREATE INDEX image_pid ON dex.image USING btree (pid) WITH (fillfactor='100');


--
-- Name: org_area_unit; Type: INDEX; Schema: dex; Owner: -
--

CREATE INDEX org_area_unit ON dex.org_area USING btree (unit_id) WITH (fillfactor='100');


--
-- Name: org_cog_pid6_key; Type: INDEX; Schema: dex; Owner: -
--

CREATE UNIQUE INDEX org_cog_pid6_key ON dex.org USING btree (cog_pid6) WITH (fillfactor='100') WHERE (cog_pid6 IS NOT NULL);


--
-- Name: org_ident_nid; Type: INDEX; Schema: dex; Owner: -
--

CREATE INDEX org_ident_nid ON dex.org_ident USING btree (nid) WITH (fillfactor='100');


--
-- Name: org_iso_3166_2_key; Type: INDEX; Schema: dex; Owner: -
--

CREATE UNIQUE INDEX org_iso_3166_2_key ON dex.org USING btree (iso_3166_2) WITH (fillfactor='100') WHERE (iso_3166_2 IS NOT NULL);


--
-- Name: org_kind; Type: INDEX; Schema: dex; Owner: -
--

CREATE INDEX org_kind ON dex.org USING btree (kid, country) WITH (fillfactor='100');


--
-- Name: org_location_nid; Type: INDEX; Schema: dex; Owner: -
--

CREATE INDEX org_location_nid ON dex.org_location USING btree (nid) WITH (fillfactor='100') WHERE (NOT retracted);


--
-- Name: org_parent; Type: INDEX; Schema: dex; Owner: -
--

CREATE INDEX org_parent ON dex.org USING btree (parent_nid) WITH (fillfactor='100');


--
-- Name: org_relation_child; Type: INDEX; Schema: dex; Owner: -
--

CREATE INDEX org_relation_child ON dex.org_relation USING btree (child_nid) WITH (fillfactor='100');


--
-- Name: org_wikidata_q_key; Type: INDEX; Schema: dex; Owner: -
--

CREATE UNIQUE INDEX org_wikidata_q_key ON dex.org USING btree (wikidata_q) WITH (fillfactor='100') WHERE (wikidata_q IS NOT NULL);


--
-- Name: person_ident_pid; Type: INDEX; Schema: dex; Owner: -
--

CREATE INDEX person_ident_pid ON dex.person_ident USING btree (pid) WITH (fillfactor='100');


--
-- Name: person_name_trgm; Type: INDEX; Schema: dex; Owner: -
--

CREATE INDEX person_name_trgm ON dex.person USING gin (lower(name) gin_trgm_ops);


--
-- Name: person_role_org; Type: INDEX; Schema: dex; Owner: -
--

CREATE INDEX person_role_org ON dex.person_role USING btree (org_nid) WITH (fillfactor='100');


--
-- Name: person_role_pid; Type: INDEX; Schema: dex; Owner: -
--

CREATE INDEX person_role_pid ON dex.person_role USING btree (pid) WITH (fillfactor='100');


--
-- Name: person_role_unit; Type: INDEX; Schema: dex; Owner: -
--

CREATE INDEX person_role_unit ON dex.person_role USING btree (unit_id) WITH (fillfactor='100');


--
-- Name: org org_id_check; Type: TRIGGER; Schema: dex; Owner: -
--

CREATE TRIGGER org_id_check BEFORE INSERT OR UPDATE OF entity_id, kid ON dex.org FOR EACH ROW EXECUTE FUNCTION dex.org_id_check();


--
-- Name: geo_plan geo_plan_country_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.geo_plan
    ADD CONSTRAINT geo_plan_country_fkey FOREIGN KEY (country) REFERENCES dex.country(iso2);


--
-- Name: geo_plan geo_plan_source_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.geo_plan
    ADD CONSTRAINT geo_plan_source_id_fkey FOREIGN KEY (source_id) REFERENCES dex.source(source_id);


--
-- Name: geo_plan geo_plan_unit_type_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.geo_plan
    ADD CONSTRAINT geo_plan_unit_type_fkey FOREIGN KEY (unit_type) REFERENCES dex.geo_unit_type(unit_type);


--
-- Name: geo_unit geo_unit_country_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.geo_unit
    ADD CONSTRAINT geo_unit_country_fkey FOREIGN KEY (country) REFERENCES dex.country(iso2);


--
-- Name: geo_unit geo_unit_parent_unit_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.geo_unit
    ADD CONSTRAINT geo_unit_parent_unit_id_fkey FOREIGN KEY (parent_unit_id) REFERENCES dex.geo_unit(unit_id);


--
-- Name: geo_unit geo_unit_plan_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.geo_unit
    ADD CONSTRAINT geo_unit_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES dex.geo_plan(plan_id);


--
-- Name: image image_license_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.image
    ADD CONSTRAINT image_license_id_fkey FOREIGN KEY (license_id) REFERENCES dex.license(license_id);


--
-- Name: image image_nid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.image
    ADD CONSTRAINT image_nid_fkey FOREIGN KEY (nid) REFERENCES dex.org(nid) ON DELETE CASCADE;


--
-- Name: image image_pid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.image
    ADD CONSTRAINT image_pid_fkey FOREIGN KEY (pid) REFERENCES dex.person(pid) ON DELETE CASCADE;


--
-- Name: org_alias org_alias_nid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_alias
    ADD CONSTRAINT org_alias_nid_fkey FOREIGN KEY (nid) REFERENCES dex.org(nid) ON DELETE CASCADE;


--
-- Name: org_alias org_alias_src_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_alias
    ADD CONSTRAINT org_alias_src_fkey FOREIGN KEY (src) REFERENCES dex.source(sid);


--
-- Name: org_area org_area_nid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_area
    ADD CONSTRAINT org_area_nid_fkey FOREIGN KEY (nid) REFERENCES dex.org(nid) ON DELETE CASCADE;


--
-- Name: org_area org_area_src_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_area
    ADD CONSTRAINT org_area_src_fkey FOREIGN KEY (src) REFERENCES dex.source(sid);


--
-- Name: org_area org_area_unit_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_area
    ADD CONSTRAINT org_area_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES dex.geo_unit(unit_id) ON DELETE CASCADE;


--
-- Name: org org_cid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org
    ADD CONSTRAINT org_cid_fkey FOREIGN KEY (cid) REFERENCES dex.org_class(cid);


--
-- Name: org org_country_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org
    ADD CONSTRAINT org_country_fkey FOREIGN KEY (country) REFERENCES dex.country(iso2);


--
-- Name: org org_csch_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org
    ADD CONSTRAINT org_csch_fkey FOREIGN KEY (csch) REFERENCES dex.id_scheme(sch);


--
-- Name: org org_fs_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org
    ADD CONSTRAINT org_fs_fkey FOREIGN KEY (fs) REFERENCES dex.flagset(fs);


--
-- Name: org_ident org_ident_nid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_ident
    ADD CONSTRAINT org_ident_nid_fkey FOREIGN KEY (nid) REFERENCES dex.org(nid) ON DELETE CASCADE;


--
-- Name: org_ident org_ident_sch_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_ident
    ADD CONSTRAINT org_ident_sch_fkey FOREIGN KEY (sch) REFERENCES dex.id_scheme(sch);


--
-- Name: org org_kid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org
    ADD CONSTRAINT org_kid_fkey FOREIGN KEY (kid) REFERENCES dex.kind(kid);


--
-- Name: org_location org_location_country_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_location
    ADD CONSTRAINT org_location_country_fkey FOREIGN KEY (country) REFERENCES dex.country(iso2);


--
-- Name: org_location org_location_nid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_location
    ADD CONSTRAINT org_location_nid_fkey FOREIGN KEY (nid) REFERENCES dex.org(nid) ON DELETE CASCADE;


--
-- Name: org_location org_location_src_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_location
    ADD CONSTRAINT org_location_src_fkey FOREIGN KEY (src) REFERENCES dex.source(sid);


--
-- Name: org org_parent_nid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org
    ADD CONSTRAINT org_parent_nid_fkey FOREIGN KEY (parent_nid) REFERENCES dex.org(nid);


--
-- Name: org_relation org_relation_child_nid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_relation
    ADD CONSTRAINT org_relation_child_nid_fkey FOREIGN KEY (child_nid) REFERENCES dex.org(nid);


--
-- Name: org_relation org_relation_parent_nid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_relation
    ADD CONSTRAINT org_relation_parent_nid_fkey FOREIGN KEY (parent_nid) REFERENCES dex.org(nid);


--
-- Name: org_relation org_relation_src_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org_relation
    ADD CONSTRAINT org_relation_src_fkey FOREIGN KEY (src) REFERENCES dex.source(sid);


--
-- Name: org org_src_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org
    ADD CONSTRAINT org_src_fkey FOREIGN KEY (src) REFERENCES dex.source(sid);


--
-- Name: org org_thumb_image_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.org
    ADD CONSTRAINT org_thumb_image_id_fkey FOREIGN KEY (thumb_image_id) REFERENCES dex.image(image_id) DEFERRABLE INITIALLY DEFERRED;


--
-- Name: person person_country_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.person
    ADD CONSTRAINT person_country_fkey FOREIGN KEY (country) REFERENCES dex.country(iso2);


--
-- Name: person_ident person_ident_pid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.person_ident
    ADD CONSTRAINT person_ident_pid_fkey FOREIGN KEY (pid) REFERENCES dex.person(pid) ON DELETE CASCADE;


--
-- Name: person_ident person_ident_scheme_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.person_ident
    ADD CONSTRAINT person_ident_scheme_fkey FOREIGN KEY (scheme) REFERENCES dex.id_scheme(scheme);


--
-- Name: person_role person_role_org_nid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.person_role
    ADD CONSTRAINT person_role_org_nid_fkey FOREIGN KEY (org_nid) REFERENCES dex.org(nid);


--
-- Name: person_role person_role_pid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.person_role
    ADD CONSTRAINT person_role_pid_fkey FOREIGN KEY (pid) REFERENCES dex.person(pid) ON DELETE CASCADE;


--
-- Name: person_role person_role_source_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.person_role
    ADD CONSTRAINT person_role_source_id_fkey FOREIGN KEY (source_id) REFERENCES dex.source(source_id);


--
-- Name: person_role person_role_unit_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.person_role
    ADD CONSTRAINT person_role_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES dex.geo_unit(unit_id);


--
-- Name: person person_source_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.person
    ADD CONSTRAINT person_source_id_fkey FOREIGN KEY (source_id) REFERENCES dex.source(source_id);


--
-- Name: person person_thumb_image_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.person
    ADD CONSTRAINT person_thumb_image_id_fkey FOREIGN KEY (thumb_image_id) REFERENCES dex.image(image_id) DEFERRABLE INITIALLY DEFERRED;


--
-- Name: source source_license_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.source
    ADD CONSTRAINT source_license_id_fkey FOREIGN KEY (license_id) REFERENCES dex.license(license_id);


--
-- Name: topic topic_parent_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: -
--

ALTER TABLE ONLY dex.topic
    ADD CONSTRAINT topic_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES dex.topic(topic_id);


--
-- PostgreSQL database dump complete
--


