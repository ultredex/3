-- DRAFT (local only, never applied to Neon): greenfield view layer without PostGIS.
-- Integer coordinates are degrees x 1e5. bbox columns render in PostGIS box2d text form.
CREATE FUNCTION dex.bbox_text(x1 integer, y1 integer, x2 integer, y2 integer) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT CASE WHEN x1 IS NULL THEN NULL ELSE
   'BOX(' || trim_scale(x1/100000.0) || ' ' || trim_scale(y1/100000.0) || ',' ||
   trim_scale(x2/100000.0) || ' ' || trim_scale(y2/100000.0) || ')' END $$;
CREATE FUNCTION dex.point_wkt(x integer, y integer) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT CASE WHEN x IS NULL THEN NULL ELSE
   'POINT(' || trim_scale(x/100000.0) || ' ' || trim_scale(y/100000.0) || ')' END $$;
--
-- PostgreSQL database dump
--

\restrict tB34lb9ODRoLmHjK4rE5xQ6eAmVlN8QS7jNfbtQRRFMNWh4hohBHZjoWnorSrrC

-- Dumped from database version 18.6
-- Dumped by pg_dump version 18.6




--
-- Name: officeholder; Type: TABLE; Schema: dex; Owner: postgres
--

CREATE TABLE dex.officeholder (
    id integer NOT NULL,
    unit_id integer,
    org_nid integer NOT NULL,
    unit_layer text,
    unit_geoid text,
    unit_vintage smallint,
    unit_plan text,
    unit_key text,
    boundary_set text,
    join_status text NOT NULL,
    source_record_id text,
    seat text,
    district text,
    pid integer,
    name text NOT NULL,
    party text,
    party_raw text,
    status text NOT NULL,
    date_flags text,
    valid_from date,
    valid_to date,
    official_check text,
    source_id text,
    upstream_url text,
    CONSTRAINT officeholder_check CHECK (((status <> 'vacant'::text) OR (pid IS NULL))),
    CONSTRAINT officeholder_check1 CHECK (((join_status <> 'joined'::text) OR (unit_id IS NOT NULL))),
    CONSTRAINT officeholder_check2 CHECK (((valid_to IS NULL) OR (valid_from IS NULL) OR (valid_to >= valid_from)))
);



--
-- Name: officeholder_id_seq; Type: SEQUENCE; Schema: dex; Owner: postgres
--

ALTER TABLE dex.officeholder ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.officeholder_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: officeholder officeholder_pkey; Type: CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.officeholder
    ADD CONSTRAINT officeholder_pkey PRIMARY KEY (id);


--
-- Name: officeholder_pid; Type: INDEX; Schema: dex; Owner: postgres
--

CREATE INDEX officeholder_pid ON dex.officeholder USING btree (pid);


--
-- Name: officeholder_uniq; Type: INDEX; Schema: dex; Owner: postgres
--

CREATE UNIQUE INDEX officeholder_uniq ON dex.officeholder USING btree (unit_id, seat, pid, valid_from) NULLS NOT DISTINCT WHERE (join_status = 'joined'::text);


--
-- Name: officeholder_unit; Type: INDEX; Schema: dex; Owner: postgres
--

CREATE INDEX officeholder_unit ON dex.officeholder USING btree (unit_id);


--
-- Name: officeholder officeholder_org_nid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.officeholder
    ADD CONSTRAINT officeholder_org_nid_fkey FOREIGN KEY (org_nid) REFERENCES dex.org(nid);


--
-- Name: officeholder officeholder_pid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.officeholder
    ADD CONSTRAINT officeholder_pid_fkey FOREIGN KEY (pid) REFERENCES dex.person(pid);


--
-- Name: officeholder officeholder_source_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.officeholder
    ADD CONSTRAINT officeholder_source_id_fkey FOREIGN KEY (source_id) REFERENCES dex.source(source_id);


--
-- Name: officeholder officeholder_unit_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.officeholder
    ADD CONSTRAINT officeholder_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES dex.geo_unit(unit_id);


--
-- PostgreSQL database dump complete
--

\unrestrict tB34lb9ODRoLmHjK4rE5xQ6eAmVlN8QS7jNfbtQRRFMNWh4hohBHZjoWnorSrrC


--
-- PostgreSQL database dump
--

\restrict PSTEcWsRldHpGg9GzqKb10rUpQegbHoLblyi9qgF2TZPYOEa6mRnDmFq9RsQZ8P

-- Dumped from database version 18.6
-- Dumped by pg_dump version 18.6




--
-- Name: image_source; Type: TABLE; Schema: dex; Owner: postgres
--

CREATE TABLE dex.image_source (
    image_id integer NOT NULL,
    sid smallint NOT NULL,
    ord smallint DEFAULT 1 NOT NULL
)
WITH (fillfactor='100');



--
-- Name: TABLE image_source; Type: COMMENT; Schema: dex; Owner: postgres
--

COMMENT ON TABLE dex.image_source IS 'v3 entity_image_source / entity_image.source_set equivalent (compact sid). Batch srclinks-20261104 r3. Filled from v3 Neon dump 2026-10-20 entity_image.source_set matched on (entity_id, role, file).';


--
-- Name: image_x; Type: VIEW; Schema: dex; Owner: postgres
--

CREATE VIEW dex.image_x AS
 SELECT image_id,
    nid,
    pid,
    role,
    url,
    file,
    license_id,
    license_raw,
    attribution,
    source_url,
    sha256,
    public,
    is_trademark,
    retrieved_at,
    COALESCE(url, ('https://commons.wikimedia.org/wiki/Special:FilePath/'::text || replace(file, ' '::text, '_'::text))) AS url_full
   FROM dex.image i;



--
-- Name: location_unit; Type: TABLE; Schema: dex; Owner: postgres
--

CREATE TABLE dex.location_unit (
    loc_id integer NOT NULL,
    unit_id integer NOT NULL
);



--
-- Name: officeholder_source; Type: TABLE; Schema: dex; Owner: postgres
--

CREATE TABLE dex.officeholder_source (
    officeholder_id integer NOT NULL,
    sid smallint NOT NULL,
    ord smallint NOT NULL
);



--
-- Name: org_source; Type: TABLE; Schema: dex; Owner: postgres
--

CREATE TABLE dex.org_source (
    nid integer NOT NULL,
    sid smallint NOT NULL,
    ord smallint NOT NULL
);



--
-- Name: org_topic; Type: TABLE; Schema: dex; Owner: postgres
--

CREATE TABLE dex.org_topic (
    nid integer NOT NULL,
    topic_id smallint NOT NULL,
    is_primary boolean DEFAULT false NOT NULL,
    method text
);



--
-- Name: org_x; Type: VIEW; Schema: dex; Owner: postgres
--

CREATE VIEW dex.org_x AS
 SELECT o.nid,
    o.entity_id,
    k.kind,
    o.name,
    NULL::text AS name_local,
    o.brand_name,
    o.country,
    o.admin1,
    f.state_fips,
    o.parent_nid,
    c.level,
    c.gov_status,
    c.gov_type,
    o.wikidata_q,
    NULL::character(20) AS lei,
    o.iso_3166_2,
    sc.scheme AS code_scheme,
    o.code,
    o.website,
    o.thumb_image_id,
    o.description,
    o.valid_from,
    o.valid_to,
    fl.flags,
    NULLIF((COALESCE(o.meta, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object('v3_origin', s.v3_origin, 'label', (o.label)::text))), '{}'::jsonb) AS meta,
    s.source_id,
    COALESCE(o.n_points, 0) AS n_points,
    (COALESCE((o.n_areas)::integer, 0))::smallint AS n_areas,
    dex.bbox_text(o.map_bbox_xmin, o.map_bbox_ymin, o.map_bbox_xmax, o.map_bbox_ymax) AS map_bbox,
    o.cog_pid6,
    o.kid,
    o.src,
    o.label
   FROM ((((((dex.org o
     JOIN dex.kind k USING (kid))
     JOIN dex.source s ON ((s.sid = o.src)))
     LEFT JOIN dex.admin1_fips f USING (admin1))
     LEFT JOIN dex.org_class c USING (cid))
     LEFT JOIN dex.flagset fl USING (fs))
     LEFT JOIN dex.id_scheme sc ON ((sc.sch = o.csch)));



--
-- Name: person_location; Type: TABLE; Schema: dex; Owner: postgres
--

CREATE TABLE dex.person_location (
    ploc_id integer NOT NULL,
    pid integer NOT NULL,
    role text NOT NULL,
    address text,
    lon integer,
    lat integer,
    country character(2) DEFAULT 'us'::bpchar NOT NULL,
    valid_from date,
    valid_to date,
    source_id text,
    CONSTRAINT person_location_role_check CHECK ((role = ANY (ARRAY['campaign_office'::text, 'district_office'::text, 'capitol_office'::text, 'mailing'::text])))
);



--
-- Name: person_location_ploc_id_seq; Type: SEQUENCE; Schema: dex; Owner: postgres
--

ALTER TABLE dex.person_location ALTER COLUMN ploc_id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME dex.person_location_ploc_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: person_source; Type: TABLE; Schema: dex; Owner: postgres
--

CREATE TABLE dex.person_source (
    pid integer NOT NULL,
    sid smallint NOT NULL,
    ord smallint NOT NULL
);



--
-- Name: postal_code; Type: TABLE; Schema: dex; Owner: postgres
--

CREATE TABLE dex.postal_code (
    country character(2) NOT NULL,
    code text NOT NULL,
    name text,
    admin1 text,
    lat integer,
    lon integer,
    bbox_xmin integer,
    bbox_ymin integer,
    bbox_xmax integer,
    bbox_ymax integer,
    src smallint NOT NULL,
    CONSTRAINT postal_code_admin1_check CHECK ((admin1 ~ '^[a-z]{2}-[a-z0-9]{1,3}$'::text)),
    CONSTRAINT postal_code_code_check CHECK ((code ~ '^[A-Z0-9][A-Z0-9 -]*$'::text)),
    CONSTRAINT postal_code_lat_check CHECK (((lat >= '-9000000'::integer) AND (lat <= 9000000))),
    CONSTRAINT postal_code_lon_check CHECK (((lon >= '-18000000'::integer) AND (lon <= 18000000)))
)
WITH (fillfactor='100');



--
-- Name: TABLE postal_code; Type: COMMENT; Schema: dex; Owner: postgres
--

COMMENT ON TABLE dex.postal_code IS 'Postal codes worldwide (code level a person types). Shapes/points are static files, see migrations/0004_postal.sql.';


--
-- Name: source_set_member; Type: TABLE; Schema: dex; Owner: postgres
--

CREATE TABLE dex.source_set_member (
    source_set text NOT NULL,
    ord smallint NOT NULL,
    source_id text NOT NULL,
    CONSTRAINT source_set_member_source_set_check CHECK ((source_set ~ '^[0-9a-f]{8}$'::text))
);



--
-- Name: TABLE source_set_member; Type: COMMENT; Schema: dex; Owner: postgres
--

COMMENT ON TABLE dex.source_set_member IS 'v3 source_set_member: v3 source_sets.csv hash -> sources (v3 SCHEMA.sql). Expands dex.source v3set:<hash> placeholders. batch srclinks-20261104';


--
-- Name: source_expand; Type: VIEW; Schema: dex; Owner: postgres
--

CREATE VIEW dex.source_expand AS
 SELECT s.sid,
    COALESCE(m.source_id, s.source_id) AS source_id,
    (COALESCE((m.ord)::integer, 1))::smallint AS ord,
    (m.source_set IS NOT NULL) AS via_set
   FROM (dex.source s
     LEFT JOIN dex.source_set_member m ON ((s.source_id = ('v3set:'::text || m.source_set))));



--
-- Name: source_url; Type: TABLE; Schema: dex; Owner: postgres
--

CREATE TABLE dex.source_url (
    source_id text NOT NULL,
    ord smallint NOT NULL,
    url text NOT NULL,
    label text
);



--
-- Name: TABLE source_url; Type: COMMENT; Schema: dex; Owner: postgres
--

COMMENT ON TABLE dex.source_url IS 'v3 source_url: extra URLs per source (v3 SCHEMA.sql). dex.source.url is ord 1 in v3compat.source_url. batch srclinks-20261104';


--
-- Name: image_source image_source_pkey; Type: CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.image_source
    ADD CONSTRAINT image_source_pkey PRIMARY KEY (image_id, sid);


--
-- Name: location_unit location_unit_pkey; Type: CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.location_unit
    ADD CONSTRAINT location_unit_pkey PRIMARY KEY (loc_id, unit_id) WITH (fillfactor='100');


--
-- Name: officeholder_source officeholder_source_pkey; Type: CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.officeholder_source
    ADD CONSTRAINT officeholder_source_pkey PRIMARY KEY (officeholder_id, ord);


--
-- Name: org_source org_source_pkey; Type: CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.org_source
    ADD CONSTRAINT org_source_pkey PRIMARY KEY (nid, ord);


--
-- Name: org_topic org_topic_pkey; Type: CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.org_topic
    ADD CONSTRAINT org_topic_pkey PRIMARY KEY (nid, topic_id) WITH (fillfactor='100');


--
-- Name: person_location person_location_pkey; Type: CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.person_location
    ADD CONSTRAINT person_location_pkey PRIMARY KEY (ploc_id) WITH (fillfactor='100');


--
-- Name: person_source person_source_pkey; Type: CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.person_source
    ADD CONSTRAINT person_source_pkey PRIMARY KEY (pid, ord);


--
-- Name: source_set_member source_set_member_pkey; Type: CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.source_set_member
    ADD CONSTRAINT source_set_member_pkey PRIMARY KEY (source_set, ord);


--
-- Name: source_url source_url_pkey; Type: CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.source_url
    ADD CONSTRAINT source_url_pkey PRIMARY KEY (source_id, ord);


--
-- Name: location_unit_unit; Type: INDEX; Schema: dex; Owner: postgres
--

CREATE INDEX location_unit_unit ON dex.location_unit USING btree (unit_id) WITH (fillfactor='100');


--
-- Name: org_topic_topic; Type: INDEX; Schema: dex; Owner: postgres
--

CREATE INDEX org_topic_topic ON dex.org_topic USING btree (topic_id) WITH (fillfactor='100');


--
-- Name: person_location_pid; Type: INDEX; Schema: dex; Owner: postgres
--

CREATE INDEX person_location_pid ON dex.person_location USING btree (pid) WITH (fillfactor='100');


--
-- Name: postal_code_id; Type: INDEX; Schema: dex; Owner: postgres
--

CREATE UNIQUE INDEX postal_code_id ON dex.postal_code USING btree ((((('postal:'::text || (country)::text) || ':'::text) || replace(code, ' '::text, ''::text)))) WITH (fillfactor='100');


--
-- Name: source_set_member_source; Type: INDEX; Schema: dex; Owner: postgres
--

CREATE INDEX source_set_member_source ON dex.source_set_member USING btree (source_id);


--
-- Name: image_source image_source_image_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.image_source
    ADD CONSTRAINT image_source_image_id_fkey FOREIGN KEY (image_id) REFERENCES dex.image(image_id) ON DELETE CASCADE;


--
-- Name: image_source image_source_sid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.image_source
    ADD CONSTRAINT image_source_sid_fkey FOREIGN KEY (sid) REFERENCES dex.source(sid);


--
-- Name: location_unit location_unit_loc_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.location_unit
    ADD CONSTRAINT location_unit_loc_id_fkey FOREIGN KEY (loc_id) REFERENCES dex.org_location(loc_id) ON DELETE CASCADE;


--
-- Name: location_unit location_unit_unit_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.location_unit
    ADD CONSTRAINT location_unit_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES dex.geo_unit(unit_id) ON DELETE CASCADE;


--
-- Name: officeholder_source officeholder_source_officeholder_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.officeholder_source
    ADD CONSTRAINT officeholder_source_officeholder_id_fkey FOREIGN KEY (officeholder_id) REFERENCES dex.officeholder(id);


--
-- Name: officeholder_source officeholder_source_sid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.officeholder_source
    ADD CONSTRAINT officeholder_source_sid_fkey FOREIGN KEY (sid) REFERENCES dex.source(sid);


--
-- Name: org_source org_source_nid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.org_source
    ADD CONSTRAINT org_source_nid_fkey FOREIGN KEY (nid) REFERENCES dex.org(nid);


--
-- Name: org_source org_source_sid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.org_source
    ADD CONSTRAINT org_source_sid_fkey FOREIGN KEY (sid) REFERENCES dex.source(sid);


--
-- Name: org_topic org_topic_nid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.org_topic
    ADD CONSTRAINT org_topic_nid_fkey FOREIGN KEY (nid) REFERENCES dex.org(nid) ON DELETE CASCADE;


--
-- Name: org_topic org_topic_topic_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.org_topic
    ADD CONSTRAINT org_topic_topic_id_fkey FOREIGN KEY (topic_id) REFERENCES dex.topic(topic_id);


--
-- Name: person_location person_location_country_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.person_location
    ADD CONSTRAINT person_location_country_fkey FOREIGN KEY (country) REFERENCES dex.country(iso2);


--
-- Name: person_location person_location_pid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.person_location
    ADD CONSTRAINT person_location_pid_fkey FOREIGN KEY (pid) REFERENCES dex.person(pid) ON DELETE CASCADE;


--
-- Name: person_location person_location_source_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.person_location
    ADD CONSTRAINT person_location_source_id_fkey FOREIGN KEY (source_id) REFERENCES dex.source(source_id);


--
-- Name: person_source person_source_pid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.person_source
    ADD CONSTRAINT person_source_pid_fkey FOREIGN KEY (pid) REFERENCES dex.person(pid);


--
-- Name: person_source person_source_sid_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.person_source
    ADD CONSTRAINT person_source_sid_fkey FOREIGN KEY (sid) REFERENCES dex.source(sid);


--
-- Name: postal_code postal_code_country_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.postal_code
    ADD CONSTRAINT postal_code_country_fkey FOREIGN KEY (country) REFERENCES dex.country(iso2);


--
-- Name: postal_code postal_code_src_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.postal_code
    ADD CONSTRAINT postal_code_src_fkey FOREIGN KEY (src) REFERENCES dex.source(sid);


--
-- Name: source_set_member source_set_member_source_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.source_set_member
    ADD CONSTRAINT source_set_member_source_id_fkey FOREIGN KEY (source_id) REFERENCES dex.source(source_id);


--
-- Name: source_url source_url_source_id_fkey; Type: FK CONSTRAINT; Schema: dex; Owner: postgres
--

ALTER TABLE ONLY dex.source_url
    ADD CONSTRAINT source_url_source_id_fkey FOREIGN KEY (source_id) REFERENCES dex.source(source_id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict PSTEcWsRldHpGg9GzqKb10rUpQegbHoLblyi9qgF2TZPYOEa6mRnDmFq9RsQZ8P


--
-- PostgreSQL database dump
--

\restrict Eov0L5ztmTGC0HIsaeGYY0oH1Uy3l1XAIbgM0y7is7atahLEUGkbIdAPNWSYfrw

-- Dumped from database version 18.6
-- Dumped by pg_dump version 18.6


--
-- Name: dex_api; Type: SCHEMA; Schema: -; Owner: postgres
--

CREATE SCHEMA dex_api;



--
-- Name: dex_web; Type: SCHEMA; Schema: -; Owner: postgres
--

CREATE SCHEMA dex_web;



--
-- Name: v3compat; Type: SCHEMA; Schema: -; Owner: postgres
--

CREATE SCHEMA v3compat;



--
-- Name: SCHEMA v3compat; Type: COMMENT; Schema: -; Owner: postgres
--

COMMENT ON SCHEMA v3compat IS 'v3 (usd.*) shaped read-only views over Ultredex dex.*; built 2026-11-02 against v3/build 8b42394b';


--
-- Name: v1_alias; Type: VIEW; Schema: dex_api; Owner: postgres
--

CREATE VIEW dex_api.v1_alias AS
 SELECT o.entity_id,
    a.alias,
    (a.kind)::text AS scheme,
    a.lang
   FROM (dex.org_alias a
     JOIN dex.org o USING (nid))
UNION ALL
 SELECT o.entity_id,
    i.value AS alias,
    s.scheme,
    NULL::text AS lang
   FROM ((dex.org_ident i
     JOIN dex.id_scheme s USING (sch))
     JOIN dex.org o USING (nid))
UNION ALL
 SELECT org.entity_id,
    substr(org.entity_id, 7) AS alias,
    'ipeds'::text AS scheme,
    NULL::text AS lang
   FROM dex.org
  WHERE (org.entity_id ~~ 'ipeds:%'::text)
UNION ALL
 SELECT org.entity_id,
    ('Q'::text || org.wikidata_q) AS alias,
    'wikidata'::text AS scheme,
    NULL::text AS lang
   FROM dex.org
  WHERE (org.wikidata_q IS NOT NULL)
UNION ALL
 SELECT org.entity_id,
    org.iso_3166_2 AS alias,
    'iso3166_2'::text AS scheme,
    NULL::text AS lang
   FROM dex.org
  WHERE (org.iso_3166_2 IS NOT NULL)
UNION ALL
 SELECT org.entity_id,
    org.cog_pid6 AS alias,
    'cog_pid6'::text AS scheme,
    NULL::text AS lang
   FROM dex.org
  WHERE (org.cog_pid6 IS NOT NULL)
UNION ALL
 SELECT org_x.entity_id,
    org_x.code AS alias,
    org_x.code_scheme AS scheme,
    NULL::text AS lang
   FROM dex.org_x
  WHERE (org_x.code IS NOT NULL);



--
-- Name: v1_country; Type: VIEW; Schema: dex_api; Owner: postgres
--

CREATE VIEW dex_api.v1_country AS
 SELECT iso2,
    name,
    fh_status,
    fh_edition,
    in_coverage
   FROM dex.country;



--
-- Name: v1_dataset; Type: VIEW; Schema: dex_api; Owner: postgres
--

CREATE VIEW dex_api.v1_dataset AS
 SELECT dataset_version,
    built_at,
    sha256,
    phase,
    coverage_id,
    verified_lists
   FROM dex.dataset
  ORDER BY dataset_version DESC
 LIMIT 1;



--
-- Name: v1_image; Type: VIEW; Schema: dex_api; Owner: postgres
--

CREATE VIEW dex_api.v1_image AS
 SELECT o.entity_id,
    (i.role)::text AS role,
    COALESCE(i.file, i.url_full) AS file,
    i.license_id AS license,
    i.attribution,
    i.source_url,
    i.sha256
   FROM (dex.image_x i
     JOIN dex.org o USING (nid))
  WHERE (i.public AND (i.license_id IS NOT NULL));



--
-- Name: v1_node; Type: VIEW; Schema: dex_api; Owner: postgres
--

CREATE VIEW dex_api.v1_node AS
 SELECT o.entity_id AS node_id,
    o.country AS iso2,
        CASE
            WHEN (o.kind = 'nation'::text) THEN 'country'::text
            WHEN (o.kind = 'branch'::text) THEN 'branch'::text
            ELSE 'institution'::text
        END AS kind,
    (o.meta ->> 'branch'::text) AS branch,
    o.name,
    o.name_local,
    p.entity_id AS parent_id,
    ((o.meta ->> 'sort'::text))::smallint AS sort,
    o.valid_from,
    o.valid_to,
        CASE
            WHEN (o.wikidata_q IS NOT NULL) THEN ('Q'::text || o.wikidata_q)
            ELSE NULL::text
        END AS wikidata,
    o.source_id
   FROM (dex.org_x o
     LEFT JOIN dex.org p ON ((p.nid = o.parent_nid)))
  WHERE (o.kind = ANY (ARRAY['nation'::text, 'branch'::text, 'head_of_state'::text, 'executive'::text, 'chamber'::text, 'court'::text, 'independent_body'::text]));



--
-- Name: v1_org; Type: VIEW; Schema: dex_api; Owner: postgres
--

CREATE VIEW dex_api.v1_org AS
 SELECT o.entity_id,
    o.kind,
    o.level,
    t.slug AS category,
    p.entity_id AS parent_entity_id,
    o.name,
    o.brand_name,
    o.country,
    o.state_fips,
        CASE
            WHEN (o.wikidata_q IS NOT NULL) THEN ('wikidata:Q'::text || o.wikidata_q)
            ELSE NULL::text
        END AS wikidata,
    o.code_scheme,
    o.code,
    o.cog_pid6,
    o.iso_3166_2,
    o.gov_status,
    o.gov_type,
    o.valid_from,
    o.valid_to,
    o.flags,
    o.meta
   FROM ((((dex.org_x o
     LEFT JOIN dex.org p ON ((p.nid = o.parent_nid)))
     JOIN dex.kind k ON ((k.kid = o.kid)))
     LEFT JOIN dex.org_topic ot ON (((ot.nid = o.nid) AND ot.is_primary)))
     LEFT JOIN dex.topic t ON ((t.topic_id = COALESCE(ot.topic_id, ( SELECT topic.topic_id
           FROM dex.topic
          WHERE (topic.slug = ((k.family || '/'::text) || k.kind)))))));



--
-- Name: v1_org_geoid; Type: VIEW; Schema: dex_api; Owner: postgres
--

CREATE VIEW dex_api.v1_org_geoid AS
 SELECT o.entity_id,
    u.unit_key AS geoid,
    g.unit_type AS unit_layer,
    (a.role)::text AS relation,
    COALESCE(g.legacy_slug, g.slug) AS boundary_set,
    (((a.unit_in_org_bp)::numeric / 10000.0))::numeric(5,4) AS share_of_geoid_in_org,
    (((a.org_in_unit_bp)::numeric / 10000.0))::numeric(5,4) AS share_of_org_in_geoid,
    (g.vintage_year)::text AS vintage
   FROM (((dex.org_area a
     JOIN dex.org o USING (nid))
     JOIN dex.geo_unit u USING (unit_id))
     JOIN dex.geo_plan g USING (plan_id))
  WHERE (g.country = 'us'::bpchar);



--
-- Name: v1_org_location; Type: VIEW; Schema: dex_api; Owner: postgres
--

CREATE VIEW dex_api.v1_org_location AS
 SELECT l.location_key,
    o.entity_id,
    (l.role)::text AS role,
    COALESCE(l.name, o.name) AS name,
    l.address,
    (l.lon)::double precision / (100000)::double precision AS lon,
    (l.lat)::double precision / (100000)::double precision AS lat,
    (upper((l.country)::text))::character(2) AS country_code,
    NULL::text AS geoid,
    (l.county_geoid)::text AS county_geoid,
    f.state_fips,
    ( SELECT u.unit_key
           FROM ((dex.location_unit lu
             JOIN dex.geo_unit u USING (unit_id))
             JOIN dex.geo_plan g USING (plan_id))
          WHERE ((lu.loc_id = l.loc_id) AND (g.unit_type = 'ushouse'::text) AND g.is_current)
         LIMIT 1) AS ushouse_geoid,
    l.retracted,
    l.retrieved_at
   FROM ((dex.org_location l
     JOIN dex.org o USING (nid))
     LEFT JOIN dex.admin1_fips f ON (((f.state_fips)::text = "left"((l.county_geoid)::text, 2))));



--
-- Name: v1_org_relation; Type: VIEW; Schema: dex_api; Owner: postgres
--

CREATE VIEW dex_api.v1_org_relation AS
 SELECT c.entity_id AS child_entity_id,
    p.entity_id AS parent_entity_id,
    (r.relation)::text AS relation,
    NULL::date AS valid_from,
    NULL::date AS valid_to,
    s.source_id
   FROM (((dex.org_relation r
     JOIN dex.org c ON ((c.nid = r.child_nid)))
     JOIN dex.org p ON ((p.nid = r.parent_nid)))
     LEFT JOIN dex.source s ON ((s.sid = r.src)));



--
-- Name: v1_postal_code; Type: VIEW; Schema: dex_api; Owner: postgres
--

CREATE VIEW dex_api.v1_postal_code AS
 SELECT ((('postal:'::text || (p.country)::text) || ':'::text) || replace(p.code, ' '::text, ''::text)) AS id,
    p.country,
    p.code,
    p.name,
    p.admin1,
    ((p.lat)::double precision / ('100000'::numeric)::double precision) AS lat,
    ((p.lon)::double precision / ('100000'::numeric)::double precision) AS lon,
    dex.bbox_text(p.bbox_xmin, p.bbox_ymin, p.bbox_xmax, p.bbox_ymax) AS bbox,
    s.source_id AS source
   FROM (dex.postal_code p
     JOIN dex.source s ON ((s.sid = p.src)));



--
-- Name: v1_source; Type: VIEW; Schema: dex_api; Owner: postgres
--

CREATE VIEW dex_api.v1_source AS
 SELECT source_id,
    title,
    publisher,
    url,
    retrieved_at,
    license_id AS license
   FROM dex.source;



--
-- Name: v1_person; Type: VIEW; Schema: dex_web; Owner: postgres
--

CREATE VIEW dex_web.v1_person AS
 SELECT p.person_id,
    p.name,
    p.given_name,
    p.family_name,
    p.country,
    p.website,
    i.url_full AS thumbnail_url,
    i.license_id AS thumbnail_license,
    i.attribution AS thumbnail_attribution,
        CASE
            WHEN (p.wikidata_q IS NOT NULL) THEN ('wikidata:Q'::text || p.wikidata_q)
            ELSE NULL::text
        END AS wikidata
   FROM (dex.person p
     LEFT JOIN dex.image_x i ON (((i.image_id = p.thumb_image_id) AND i.public)));



--
-- Name: v1_person_role; Type: VIEW; Schema: dex_web; Owner: postgres
--

CREATE VIEW dex_web.v1_person_role AS
 SELECT p.person_id,
    r.role_type,
    r.office,
    o.entity_id AS org_entity_id,
    g.slug AS plan,
    u.unit_key,
    r.state_fips,
    r.party,
    r.cycle,
    r.status,
    r.incumbent_challenge,
    r.valid_from,
    r.valid_to,
    r.source_id
   FROM ((((dex.person_role r
     JOIN dex.person p USING (pid))
     LEFT JOIN dex.org o ON ((o.nid = r.org_nid)))
     LEFT JOIN dex.geo_unit u ON ((u.unit_id = r.unit_id)))
     LEFT JOIN dex.geo_plan g ON ((g.plan_id = u.plan_id)));



--
-- Name: v1_profile; Type: VIEW; Schema: dex_web; Owner: postgres
--

CREATE VIEW dex_web.v1_profile AS
 SELECT o.entity_id AS id,
    'org'::text AS type,
    o.kind,
    o.name,
    o.country,
    o.website,
    i.url_full AS thumbnail_url,
    o.n_points,
    o.n_areas,
    (o.map_bbox)::text AS bbox
   FROM (dex.org_x o
     LEFT JOIN dex.image_x i ON (((i.image_id = o.thumb_image_id) AND i.public)));



--
-- Name: v1_profile_areas; Type: VIEW; Schema: dex_web; Owner: postgres
--

CREATE VIEW dex_web.v1_profile_areas AS
 SELECT o.entity_id AS id,
    g.slug AS plan,
    u.unit_key,
    u.name,
    (a.role)::text AS role,
    dex.bbox_text(u.bbox_xmin, u.bbox_ymin, u.bbox_xmax, u.bbox_ymax) AS bbox
   FROM (((dex.org_area a
     JOIN dex.org o USING (nid))
     JOIN dex.geo_unit u USING (unit_id))
     JOIN dex.geo_plan g USING (plan_id))
UNION ALL
 SELECT p.person_id AS id,
    g.slug AS plan,
    u.unit_key,
    u.name,
    'seat_district'::text AS role,
    dex.bbox_text(u.bbox_xmin, u.bbox_ymin, u.bbox_xmax, u.bbox_ymax) AS bbox
   FROM (((dex.person_role r
     JOIN dex.person p USING (pid))
     JOIN dex.geo_unit u USING (unit_id))
     JOIN dex.geo_plan g USING (plan_id));



--
-- Name: v1_profile_points; Type: VIEW; Schema: dex_web; Owner: postgres
--

CREATE VIEW dex_web.v1_profile_points AS
 SELECT o.entity_id AS id,
    l.location_key,
    (l.role)::text AS role,
    COALESCE(l.name, o.name) AS name,
    l.address,
    ((l.lon)::numeric / (100000)::numeric)::numeric(9,5) AS lon,
    ((l.lat)::numeric / (100000)::numeric)::numeric(9,5) AS lat
   FROM (dex.org_location l
     JOIN dex.org o USING (nid))
  WHERE (NOT l.retracted)
UNION ALL
 SELECT p.person_id AS id,
    ('p'::text || pl.ploc_id) AS location_key,
    pl.role,
    p.name,
    pl.address,
    ((pl.lon)::numeric / (100000)::numeric)::numeric(9,5) AS lon,
    ((pl.lat)::numeric / (100000)::numeric)::numeric(9,5) AS lat
   FROM (dex.person_location pl
     JOIN dex.person p USING (pid))
  WHERE (pl.lon IS NOT NULL);



--
-- Name: boundary_set; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.boundary_set AS
 SELECT (plan_id)::bigint AS id,
    COALESCE(legacy_slug, slug) AS slug,
    unit_type,
    country,
        CASE
            WHEN ((admin1 IS NOT NULL) AND (country <> 'us'::bpchar)) THEN upper(split_part(admin1, '-'::text, 2))
            ELSE NULL::text
        END AS province,
    (vintage_year)::integer AS vintage_year,
    NULL::date AS valid_from,
    NULL::date AS valid_to,
    is_current,
    (1)::bigint AS owner_tenant_id,
    'public'::text AS visibility,
    NULL::bigint AS license_id,
    source_id,
    NULL::text AS price_tier,
    ( SELECT (count(*))::integer AS count
           FROM dex.geo_unit u
          WHERE (u.plan_id = p.plan_id)) AS feature_count,
    tiles_url,
    NULL::timestamp with time zone AS built_at,
    jsonb_strip_nulls(jsonb_build_object('congress', congress)) AS meta,
    slug AS udx_slug
   FROM dex.geo_plan p;



--
-- Name: entity; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.entity AS
 SELECT o.entity_id,
    k.kind,
    f.state_fips,
    NULL::text AS state,
    o.country,
        CASE
            WHEN ((o.country <> 'us'::bpchar) AND (o.admin1 IS NOT NULL)) THEN upper(split_part(o.admin1, '-'::text, 2))
            ELSE NULL::text
        END AS province,
    NULL::text AS external_id,
    '{}'::jsonb AS labels,
    o.name,
    (o.label)::text AS label,
    c.gov_status,
    po.entity_id AS parent_id,
    o.valid_from,
    o.valid_to,
    NULL::text[] AS v2_layer,
    NULL::text[] AS v2_key,
    NULL::text[] AS v2_row,
        CASE
            WHEN o.brand_name THEN o.name
            ELSE NULL::text
        END AS brand_name,
    NULL::text AS legal_form_code,
    NULL::text AS legal_form,
    NULL::smallint AS feed,
    c.level,
    c.gov_type AS type,
    o.cog_pid6,
    fl.flags,
    COALESCE(s.v3_origin, 'inst'::text) AS origin,
    NULL::text AS source_record_id,
        CASE
            WHEN (o.wikidata_q IS NOT NULL) THEN ('wikidata:Q'::text || o.wikidata_q)
            ELSE NULL::text
        END AS wikidata,
    NULL::boolean AS has_region,
    (1)::bigint AS owner_tenant_id,
    COALESCE(o.meta, '{}'::jsonb) AS meta,
    upper(o.iso_3166_2) AS iso_3166_2,
    NULL::text AS valid_from_source,
    NULL::date AS inception,
    NULL::text AS inception_precision,
    NULL::text AS inception_source,
    NULL::text AS constituent_qid,
    (o.nid)::bigint AS nid,
    sc.scheme AS code_scheme,
    o.code,
    NULL::text AS source_set,
    s.source_id AS udx_source_id,
    o.website AS udx_website,
    o.description AS udx_description,
    o.n_points AS udx_n_points
   FROM (((((((dex.org o
     JOIN dex.kind k USING (kid))
     LEFT JOIN dex.source s ON ((s.sid = o.src)))
     LEFT JOIN dex.admin1_fips f ON ((f.admin1 = o.admin1)))
     LEFT JOIN dex.org_class c USING (cid))
     LEFT JOIN dex.flagset fl USING (fs))
     LEFT JOIN dex.id_scheme sc ON ((sc.sch = o.csch)))
     LEFT JOIN dex.org po ON ((po.nid = o.parent_nid)));



--
-- Name: entity_alias; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.entity_alias AS
 SELECT a.alias,
    o.entity_id,
    NULL::bigint AS unit_id,
        CASE
            WHEN ((a.kind)::text = 'local'::text) THEN 'alt'::text
            ELSE (a.kind)::text
        END AS kind,
    NULL::text AS scheme,
    NULL::numeric(4,3) AS match_confidence,
    s.source_id,
    a.lang AS udx_lang
   FROM ((dex.org_alias a
     JOIN dex.org o USING (nid))
     LEFT JOIN dex.source s ON ((s.sid = a.src)))
UNION ALL
 SELECT i.value AS alias,
    o.entity_id,
    NULL::bigint AS unit_id,
    'external_id'::text AS kind,
    sc.scheme,
    NULL::numeric(4,3) AS match_confidence,
    NULL::text AS source_id,
    NULL::text AS udx_lang
   FROM ((dex.org_ident i
     JOIN dex.org o USING (nid))
     JOIN dex.id_scheme sc USING (sch));



--
-- Name: unit_type_def; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.unit_type_def AS
 SELECT t.unit_type,
    t.category,
    t.label,
    m.tiger_set
   FROM (dex.geo_unit_type t
     LEFT JOIN ( VALUES ('state'::text,'state'::text), ('county'::text,'county'::text), ('county_subdivision'::text,'cousub'::text), ('place'::text,'place'::text), ('ushouse'::text,'cd'::text), ('sldu'::text,'sldu'::text), ('sldl'::text,'sldl'::text), ('school_unified'::text,'unsd'::text), ('school_elementary'::text,'elsd'::text), ('school_secondary'::text,'scsd'::text)) m(unit_type, tiger_set) USING (unit_type));



--
-- Name: entity_geoid; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.entity_geoid AS
 SELECT o.entity_id,
    m.tiger_set AS unit_layer,
    u.unit_key AS geoid,
    p.vintage_year AS vintage,
    (a.role)::text AS relation,
    COALESCE(p.legacy_slug, p.slug) AS boundary_set,
    NULL::text AS overlap,
    (round(((a.unit_in_org_bp)::numeric / 10000.0), 4))::numeric(5,4) AS share_of_geoid_in_entity,
    (round(((a.org_in_unit_bp)::numeric / 10000.0), 4))::numeric(5,4) AS share_of_entity_in_geoid,
    NULL::text AS source_record_id,
    NULL::text AS source_set
   FROM ((((dex.org_area a
     JOIN dex.org o USING (nid))
     JOIN dex.geo_unit u USING (unit_id))
     JOIN dex.geo_plan p ON ((p.plan_id = u.plan_id)))
     LEFT JOIN v3compat.unit_type_def m ON ((m.unit_type = p.unit_type)));



--
-- Name: entity_geoid_source; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.entity_geoid_source AS
 SELECT o.entity_id,
    m.tiger_set AS unit_layer,
    u.unit_key AS geoid,
    p.vintage_year AS vintage,
    e.source_id,
    e.ord
   FROM (((((dex.org_area a
     JOIN dex.org o USING (nid))
     JOIN dex.geo_unit u USING (unit_id))
     JOIN dex.geo_plan p ON ((p.plan_id = u.plan_id)))
     LEFT JOIN v3compat.unit_type_def m ON ((m.unit_type = p.unit_type)))
     JOIN dex.source_expand e ON ((e.sid = a.src)));



--
-- Name: entity_image; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.entity_image AS
 SELECT (i.image_id)::bigint AS id,
    o.entity_id,
    NULL::text AS feed_entity_id,
    (i.role)::text AS role,
    i.file,
    i.url AS file_url,
    COALESCE(i.license_raw, i.license_id) AS license,
    (i.license_id = 'fair-use'::text) AS fair_use,
    NULL::text AS usage_basis,
    i.is_trademark,
    i.public,
    i.attribution,
    i.source_url,
    NULL::text AS wikidata,
    NULL::text AS served_path,
    i.sha256,
    NULL::text[] AS flags,
    (i.retrieved_at)::timestamp with time zone AS retrieved_at,
    (o.thumb_image_id = i.image_id) AS icon,
    NULL::text AS source_set,
    i.license_id AS udx_license_id
   FROM (dex.image i
     JOIN dex.org o USING (nid))
  WHERE (i.role = ANY (ARRAY['seal'::dex.image_role, 'flag'::dex.image_role, 'logo'::dex.image_role]));



--
-- Name: entity_image_source; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.entity_image_source AS
 SELECT image_id,
    source_id,
    (row_number() OVER (PARTITION BY image_id ORDER BY lo, eo))::smallint AS ord
   FROM ( SELECT l.image_id,
            e.source_id,
            min(l.ord) AS lo,
            min(e.ord) AS eo
           FROM (dex.image_source l
             JOIN dex.source_expand e ON ((e.sid = l.sid)))
          GROUP BY l.image_id, e.source_id) x;



--
-- Name: entity_location; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.entity_location AS
 SELECT (l.loc_id)::bigint AS location_id,
    l.location_key,
    (l.role)::text AS role,
    l.name,
    l.address,
    dex.point_wkt(l.lon, l.lat) AS geom,
    (l.county_geoid)::text AS geoid,
        CASE
            WHEN (cu.unit_id IS NOT NULL) THEN 'v2-2024'::text
            ELSE NULL::text
        END AS boundary_set,
    (cu.unit_id)::bigint AS unit_id,
    NULL::date AS valid_from,
    NULL::date AS valid_to,
    NULL::text AS source_record_id,
    (l.retrieved_at)::timestamp with time zone AS retrieved_at,
    NULL::text[] AS flags,
    '{}'::jsonb AS meta,
    l.retracted,
    l.country AS country_code,
    (l.nid)::bigint AS entity_nid,
    NULL::bigint AS sub_entity_nid
   FROM (dex.org_location l
     LEFT JOIN dex.geo_unit cu ON (((cu.plan_id = ( SELECT geo_plan.plan_id
           FROM dex.geo_plan
          WHERE (geo_plan.slug = 'us-county-2024'::text))) AND (cu.unit_key = (l.county_geoid)::text))));



--
-- Name: VIEW entity_location; Type: COMMENT; Schema: v3compat; Owner: postgres
--

COMMENT ON VIEW v3compat.entity_location IS 'Only the rows held in dex.org_location (HQ/office etc). Ultredex keeps establishment points in the static points pack, not in Postgres.';


--
-- Name: entity_location_source; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.entity_location_source AS
 SELECT (l.loc_id)::bigint AS location_id,
    e.source_id,
    e.ord
   FROM (dex.org_location l
     JOIN dex.source_expand e ON ((e.sid = l.src)));



--
-- Name: entity_location_unit; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.entity_location_unit AS
 SELECT (lu.loc_id)::bigint AS location_id,
    (lu.unit_id)::bigint AS unit_id,
    p.unit_type
   FROM ((dex.location_unit lu
     JOIN dex.geo_unit u USING (unit_id))
     JOIN dex.geo_plan p USING (plan_id))
  WHERE (p.unit_type = ANY (ARRAY['county'::text, 'state'::text, 'ushouse'::text]));



--
-- Name: entity_relation; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.entity_relation AS
 SELECT (r.relation)::text AS relation,
    NULL::date AS valid_from,
    NULL::date AS valid_to,
    s.source_id,
    NULL::text AS source_record_id,
    (r.method)::text AS method,
    (r.parent_nid)::bigint AS parent_nid,
    (r.child_nid)::bigint AS child_nid,
    NULL::text AS source_set,
    r.ownership_pct AS udx_ownership_pct
   FROM (dex.org_relation r
     LEFT JOIN dex.source s ON ((s.sid = r.src)));



--
-- Name: entity_source; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.entity_source AS
 SELECT entity_id,
    source_id,
    (row_number() OVER (PARTITION BY entity_id ORDER BY lo, eo))::smallint AS ord
   FROM ( SELECT o.entity_id,
            e.source_id,
            min(l.ord) AS lo,
            min(e.ord) AS eo
           FROM ((dex.org_source l
             JOIN dex.org o USING (nid))
             JOIN dex.source_expand e ON ((e.sid = l.sid)))
          GROUP BY o.entity_id, e.source_id) x;



--
-- Name: government; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.government AS
 SELECT
        CASE
            WHEN (o.entity_id = 'nation:us'::text) THEN 'us'::text
            WHEN (o.entity_id = ANY (ARRAY['us-senate'::text, 'us-house'::text])) THEN o.entity_id
            WHEN (o.entity_id ~~ 'state:%'::text) THEN ('us-'::text || substr(o.entity_id, 7))
            WHEN (o.entity_id ~~ 'chamber:%'::text) THEN (((a.state_fips)::text || '-'::text) || split_part(substr(o.entity_id, 9), '-'::text, 2))
            ELSE NULL::text
        END AS government_id,
    o.nid,
    o.entity_id,
    o.name
   FROM (dex.org o
     LEFT JOIN dex.admin1_fips a ON (((o.entity_id ~~ 'chamber:%'::text) AND (a.admin1 = ('us-'::text || split_part(substr(o.entity_id, 9), '-'::text, 1))))))
  WHERE ((o.entity_id = ANY (ARRAY['nation:us'::text, 'us-senate'::text, 'us-house'::text])) OR (o.entity_id ~~ 'state:%'::text) OR (o.entity_id ~~ 'chamber:%'::text));



--
-- Name: VIEW government; Type: COMMENT; Schema: v3compat; Owner: postgres
--

COMMENT ON VIEW v3compat.government IS 'v3 #611 governments.csv id map (us, us-senate, us-house, us-NN, NN-upper/lower) -> Ultredex org. Batch v3prs-20261102.';


--
-- Name: license; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.license AS
 SELECT NULL::bigint AS id,
    license_id AS code,
    name,
    url,
    commercial_ok,
    attribution_required,
    share_alike,
    NULL::boolean AS non_commercial
   FROM dex.license l;



--
-- Name: office_current; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.office_current AS
 SELECT ('us-house:'::text || u.unit_key) AS office_id,
    'us-house'::text AS government_id,
    u.unit_key AS unit_id,
    NULL::smallint AS senate_class,
    p.person_id,
    r.role_id
   FROM ((dex.person_role r
     JOIN dex.person p USING (pid))
     JOIN dex.geo_unit u ON ((u.unit_id = r.unit_id)))
  WHERE ((r.role_type = 'office_term'::text) AND (r.office = 'us_house'::text) AND (r.valid_to > CURRENT_DATE) AND ("right"(u.unit_key, 2) <> '98'::text))
UNION ALL
 SELECT ((('us-senate:'::text || (r.state_fips)::text) || ':c'::text) || c.cls) AS office_id,
    'us-senate'::text AS government_id,
    r.state_fips AS unit_id,
    c.cls AS senate_class,
    p.person_id,
    r.role_id
   FROM ((dex.person_role r
     JOIN dex.person p USING (pid))
     CROSS JOIN LATERAL ( SELECT (
                CASE ((EXTRACT(year FROM r.valid_to))::integer % 6)
                    WHEN 3 THEN 1
                    WHEN 5 THEN 2
                    WHEN 1 THEN 3
                    ELSE NULL::integer
                END)::smallint AS cls) c)
  WHERE ((r.role_type = 'office_term'::text) AND (r.office = 'us_senate'::text) AND (r.valid_to > CURRENT_DATE));



--
-- Name: VIEW office_current; Type: COMMENT; Schema: v3compat; Owner: postgres
--

COMMENT ON VIEW v3compat.office_current IS 'v3 #611 offices id shape for current House/Senate seats. Senate class derived from term end year (2031=c1, 2027=c2, 2029=c3); appointees serving until a special election (term end not a regular end year) get NULL class. Delegates (98) excluded as v3 has none. Batch v3prs-20261102.';


--
-- Name: officeholder_source; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.officeholder_source AS
 SELECT (officeholder_id)::bigint AS officeholder_id,
    source_id,
    (row_number() OVER (PARTITION BY x.officeholder_id ORDER BY lo, eo))::smallint AS ord
   FROM ( SELECT l.officeholder_id,
            e.source_id,
            min(l.ord) AS lo,
            min(e.ord) AS eo
           FROM (dex.officeholder_source l
             JOIN dex.source_expand e ON ((e.sid = l.sid)))
          GROUP BY l.officeholder_id, e.source_id) x;



--
-- Name: person; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.person AS
 SELECT person_id,
    split_part(person_id, ':'::text, 1) AS scheme,
    ( SELECT i.value
           FROM dex.person_ident i
          WHERE ((i.pid = p.pid) AND (i.scheme = 'bioguide'::text))
         LIMIT 1) AS bioguide,
    ( SELECT i.value
           FROM dex.person_ident i
          WHERE ((i.pid = p.pid) AND (i.scheme = 'ocd_person'::text))
         LIMIT 1) AS ocd_person,
    COALESCE(( SELECT jsonb_object_agg(x.scheme, x.vals) AS jsonb_object_agg
           FROM ( SELECT i.scheme,
                    jsonb_agg(i.value ORDER BY i.value) AS vals
                   FROM dex.person_ident i
                  WHERE ((i.pid = p.pid) AND (i.scheme <> ALL (ARRAY['bioguide'::text, 'ocd_person'::text])))
                  GROUP BY i.scheme) x), '{}'::jsonb) AS official_ids,
    NULL::text AS sources,
    NULL::text AS source_record_id,
    name,
    NULL::bigint AS candidate_id,
    jsonb_strip_nulls(jsonb_build_object('given', given_name, 'middle', middle_name, 'surname', family_name, 'suffix', suffix, 'nickname', nickname)) AS meta,
    pid AS udx_pid,
        CASE
            WHEN (wikidata_q IS NOT NULL) THEN ('wikidata:Q'::text || wikidata_q)
            ELSE NULL::text
        END AS udx_wikidata
   FROM dex.person p;



--
-- Name: person_source; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.person_source AS
 SELECT person_id,
    source_id,
    (row_number() OVER (PARTITION BY person_id ORDER BY lo, eo))::smallint AS ord
   FROM ( SELECT p.person_id,
            e.source_id,
            min(l.ord) AS lo,
            min(e.ord) AS eo
           FROM ((dex.person_source l
             JOIN dex.person p USING (pid))
             JOIN dex.source_expand e ON ((e.sid = l.sid)))
          GROUP BY p.person_id, e.source_id) x;



--
-- Name: source; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.source AS
 SELECT source_id,
    title,
    publisher,
    url,
    (retrieved_at)::timestamp with time zone AS retrieved_at,
    NULL::text AS commit,
    license_id AS license,
    NULL::bigint AS license_id,
    NULL::boolean AS non_commercial,
    NULL::boolean AS attribution_required,
    NULL::boolean AS license_verified,
    NULL::date AS license_checked_at,
    NULL::boolean AS robots_ok,
    NULL::text AS attribution,
    sha256,
    notes,
    v3_origin AS udx_v3_origin
   FROM dex.source s;



--
-- Name: source_set_member; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.source_set_member AS
 SELECT source_set,
    ord,
    source_id
   FROM dex.source_set_member;



--
-- Name: source_url; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.source_url AS
 SELECT source_id,
    (row_number() OVER (PARTITION BY source_id ORDER BY k, x.ord))::smallint AS ord,
    url,
    label
   FROM ( SELECT source.source_id,
            0 AS k,
            1 AS ord,
            source.url,
            NULL::text AS label
           FROM dex.source
          WHERE (source.url IS NOT NULL)
        UNION ALL
         SELECT source_url.source_id,
            1,
            source_url.ord,
            source_url.url,
            source_url.label
           FROM dex.source_url) x;



--
-- Name: unit; Type: VIEW; Schema: v3compat; Owner: postgres
--

CREATE VIEW v3compat.unit AS
 SELECT (u.unit_id)::bigint AS id,
    (u.plan_id)::bigint AS boundary_set_id,
    p.unit_type,
    u.unit_key,
    NULL::text AS legacy_key,
    u.name,
    '{}'::jsonb AS labels,
    u.country,
        CASE
            WHEN ((u.country <> 'us'::bpchar) AND (u.admin1 IS NOT NULL)) THEN upper(split_part(u.admin1, '-'::text, 2))
            ELSE NULL::text
        END AS province,
    NULL::text AS external_id,
    (
        CASE
            WHEN (u.country = 'us'::bpchar) THEN f.state_fips
            ELSE NULL::bpchar
        END)::character(2) AS state_fips,
    (
        CASE
            WHEN ((u.country = 'us'::bpchar) AND (u.admin1 ~~ 'us-%'::text)) THEN upper(split_part(u.admin1, '-'::text, 2))
            ELSE NULL::text
        END)::character(2) AS state_abbr,
        CASE
            WHEN (u.country = 'us'::bpchar) THEN u.unit_key
            ELSE NULL::text
        END AS geoid,
    NULL::text AS source_record_id,
    (u.parent_unit_id)::bigint AS parent_unit_id,
    NULL::text AS parent_boundary_set,
    u.area_m2,
    NULL::text AS centroid,
    dex.point_wkt(u.label_lon, u.label_lat) AS label_point,
    dex.bbox_text(u.bbox_xmin, u.bbox_ymin, u.bbox_xmax, u.bbox_ymax) AS bbox,
    '{}'::jsonb AS meta,
    NULL::text AS county_hint,
    NULL::text AS display_name,
    p.slug AS udx_plan_slug,
    u.has_geom AS udx_has_geom
   FROM ((dex.geo_unit u
     JOIN dex.geo_plan p USING (plan_id))
     LEFT JOIN dex.admin1_fips f ON ((f.admin1 = u.admin1)));



--
-- Name: SCHEMA v3compat; Type: ACL; Schema: -; Owner: postgres
--

GRANT USAGE ON SCHEMA v3compat TO PUBLIC;


--
-- PostgreSQL database dump complete
--

\unrestrict Eov0L5ztmTGC0HIsaeGYY0oH1Uy3l1XAIbgM0y7is7atahLEUGkbIdAPNWSYfrw

