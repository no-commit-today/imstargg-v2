-- 스타파워·하이퍼차지의 저장 enum 값을 사전 표기로 바꾸고, 두 테이블의 유니크 인덱스 이름을 맞춘다.
-- 대상: brawlstars_image.type, message.type, star_power·hyper_charge 의 유니크 인덱스
--   - brawlstars_image.type: STARPOWER → STAR_POWER, HYPERCHARGE → HYPER_CHARGE
--   - message.type: STARPOWER_NAME → STAR_POWER_NAME, HYPERCHARGE_NAME → HYPER_CHARGE_NAME
--   - uk_starpower__brawlstarsid → uk_star_power__brawlstarsid, uk_hypercharge__brawlstarsid → uk_hyper_charge__brawlstarsid
--   brawlstars_image.stored_name 과 저장소(S3) 경로("starpower/…", "hypercharge/…")는 그대로다. 테이블 이름도 그대로다.
--
-- 배포 순서: core-api 배포 → (모든 파드가 새 이미지인지 확인) → 바로 이 UPDATE → core-admin 을 새 코드로 다시 띄운다.
--   두 컬럼은 @Enumerated(STRING) 이라 옛 앱은 새 값을, 새 앱은 옛 값을 알아보지 못한다.
--   - core-api: 브롤러 목록·브롤러 아이템(스타파워·하이퍼차지의 이름과 이미지)을 읽는다. 조회가 모두 type 조건으로 거르므로
--     값이 어긋난 동안 오류는 나지 않고, 스타파워·하이퍼차지의 이름이 비고 이미지 주소가 null 로 나간다.
--     배포와 UPDATE 사이를 짧게 둔다. 롤링 중 옛 파드와 새 파드가 함께 있으면 어느 쪽이든 한쪽은 빈 값을 낸다.
--   - core-api 의 Caffeine 캐시(brawler: 'brawlers'·'brawlerItems', 300초)는 어긋난 동안 만든 빈 결과를 들고 있다.
--     UPDATE 뒤 최대 5분 동안 빈 값이 이어질 수 있다. 바로 맞추려면 UPDATE 뒤 core-api 를 다시 시작한다.
--     그 사이 프런트가 정적 생성(ISR)한 페이지도 다음 재생성까지 빈 값을 들고 있을 수 있다.
--   - core-admin(로컬 실행): 대시보드가 두 테이블을 findAll 로 모두 읽어, 값이 어긋나면 enum 변환 오류로 실패한다.
--     브롤러 관리 화면은 이름·이미지가 빈 채로 보인다. UPDATE 뒤에는 새 코드로 띄우고, 옛 체크아웃의 core-admin 을 운영 DB 에 붙이지 않는다.
--     관리자 API 의 이미지 유형 값(`/images/{type}`, `?type=`)도 STAR_POWER·HYPER_CHARGE 로 바뀐다(asset-collect 스킬도 함께 바꿨다).
--   - core-batch·core-worker: 두 테이블을 읽지 않아 이 순서와 무관하다.
--   - 인덱스 이름 변경은 앱이 읽지 않으므로 언제 해도 된다.
--   점검 창을 잡을 수 있으면 그 안에서 core-api 배포와 UPDATE 를 함께 하면 빈 값 구간이 없다.
--
-- 적용: lock_timeout 3s. 두 테이블은 수천 행 이하라 UPDATE 는 순간이다. 인덱스 이름 변경은 짧게 ACCESS EXCLUSIVE 락을 잡는다.
--
-- 같은 키의 새 값 행이 이미 있으면(어긋난 동안 새 core-admin 으로 다시 올린 경우) 새 값 행을 남기고 옛 값 행을 지운 뒤 바꾼다.
--   그대로 UPDATE 하면 유니크 인덱스(uk_brawlstars_image__type_brawlstarsid, uk_message__type_brawlstarsid_lang)에 걸린다.
--
-- 롤백: 옛 이미지로 되돌릴 때는 아래 역 UPDATE 를 먼저(또는 옛 이미지 배포 직후) 돌린다. 인덱스 이름은 되돌리지 않아도 된다.
--   update brawlstars_image set type = 'STARPOWER' where type = 'STAR_POWER';
--   update brawlstars_image set type = 'HYPERCHARGE' where type = 'HYPER_CHARGE';
--   update message set type = 'STARPOWER_NAME' where type = 'STAR_POWER_NAME';
--   update message set type = 'HYPERCHARGE_NAME' where type = 'HYPER_CHARGE_NAME';
--
-- 멱등: 옛 값 행만 고르고, 인덱스는 alter index if exists 라 여러 번 실행해도 같다.

set lock_timeout = '3s';

begin;

delete
from brawlstars_image prev
where prev.type in ('STARPOWER', 'HYPERCHARGE')
  and exists (select 1
              from brawlstars_image cur
              where cur.brawlstars_id = prev.brawlstars_id
                and cur.type = case prev.type when 'STARPOWER' then 'STAR_POWER' else 'HYPER_CHARGE' end);

update brawlstars_image
set type       = case type when 'STARPOWER' then 'STAR_POWER' else 'HYPER_CHARGE' end,
    updated_at = now()
where type in ('STARPOWER', 'HYPERCHARGE');

delete
from message prev
where prev.type in ('STARPOWER_NAME', 'HYPERCHARGE_NAME')
  and exists (select 1
              from message cur
              where cur.brawlstars_id = prev.brawlstars_id
                and cur.lang = prev.lang
                and cur.type = case prev.type when 'STARPOWER_NAME' then 'STAR_POWER_NAME' else 'HYPER_CHARGE_NAME' end);

update message
set type       = case type when 'STARPOWER_NAME' then 'STAR_POWER_NAME' else 'HYPER_CHARGE_NAME' end,
    updated_at = now()
where type in ('STARPOWER_NAME', 'HYPERCHARGE_NAME');

alter index if exists uk_starpower__brawlstarsid rename to uk_star_power__brawlstarsid;
alter index if exists uk_hypercharge__brawlstarsid rename to uk_hyper_charge__brawlstarsid;

commit;
