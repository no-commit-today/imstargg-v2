-- 사용자의 로그인 수단을 users 에서 user_identity 로 나눈다.
-- 대상: users, user_identity(새 테이블)
--
-- 배경: 한 사용자에 로그인 수단을 여러 개 이을 수 있게 한다. 두 번째 수단을 더한 뒤에 나누면 같은 사람이
--   수단마다 다른 사용자로 이미 가입해 있어, 그 사용자들의 데이터까지 합쳐야 한다.
--
-- 적용 시점: core-api 배포 전.
--   새 앱은 users 에 provider 없이 넣으므로, 옛 컬럼(not null)이 남아 있으면 가입이 실패한다.
--   반대로 DDL 뒤 배포 전까지 옛 앱은 로그인과 로그인 확인이 실패한다. 로그인 화면이 없고 운영에 가입한 사람이 없어
--   (2026-12-28 users 0줄) 겪을 사람이 없다. 다른 API 는 이 테이블을 읽지 않는다.
--
-- 롤백: 옛 앱(1.11.x)으로 되돌려도 뜨고 로그인만 실패한다. 로그인까지 되돌리려면, 사용자마다 수단이 하나일 때만
--   users 에 두 컬럼을 다시 만들고 user_identity 에서 채운 뒤 not null 과 유니크 인덱스를 건다.
--
-- 멱등: 한 번만 적용된다. 다시 실행하면 없는 컬럼을 읽다 실패하고 트랜잭션째 되돌아가 바뀌는 것이 없다.

begin;

set local lock_timeout = '3s';

create table if not exists user_identity
(
    user_identity_id bigint generated always as identity primary key,
    user_id          bigint       not null,
    provider         varchar(32)  not null,
    provider_user_id varchar(255) not null,
    created_at       timestamptz  not null default now(),
    updated_at       timestamptz  not null default now()
);
create unique index if not exists uk_user_identity__provider__provider_user_id
    on user_identity (provider, provider_user_id);
create index if not exists ix_user_identity__user_id on user_identity (user_id);

lock table users in access exclusive mode;

insert into user_identity (user_id, provider, provider_user_id, created_at, updated_at)
select user_id, provider, provider_user_id, created_at, updated_at
from users;

-- uk_users__provider__provider_user_id 도 컬럼과 함께 사라진다
alter table users
    drop column provider,
    drop column provider_user_id;

commit;
