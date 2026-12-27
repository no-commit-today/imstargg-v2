-- 구글 로그인의 사용자와 로그인 세션 테이블.
-- 적용 시점: core-api 배포 전.
-- 영향: 빈 테이블 둘을 새로 만든다. 옛 앱에 영향 없다.
-- 롤백: 가입한 사람이 없을 때만 drop table if exists user_session, users;
-- 멱등: 여러 번 실행해도 같다.
-- users table
create table if not exists users
(
    user_id          bigint generated always as identity primary key,
    provider         varchar(32)  not null,
    provider_user_id varchar(255) not null,
    created_at       timestamptz  not null default now(),
    updated_at       timestamptz  not null default now()
);
create unique index if not exists uk_users__provider__provider_user_id
    on users (provider, provider_user_id);

-- user_session table
create table if not exists user_session
(
    user_session_id bigint generated always as identity primary key,
    user_id         bigint      not null,
    token_hash      varchar(64) not null,
    expires_at      timestamptz not null,
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now()
);
create unique index if not exists uk_user_session__token_hash on user_session (token_hash);
create index if not exists ix_user_session__user_id on user_session (user_id);
