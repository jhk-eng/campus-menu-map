#!/usr/bin/env python3
"""공개 자료로 data/restaurants.json을 다시 만든다. (필요: pip install pyproj)

사용법: python3 scripts/build_catalog.py               메뉴 자료를 받은 식당만 (지금 쓰는 데이터)
        python3 scripts/build_catalog.py <CSV 폴더>    교내와 교외 1km 전체
CSV는 서울 열린데이터광장에서 받은 OA-18662(일반음식점), OA-18687(휴게음식점),
OA-18412(제과점영업) 노원구 파일이며 이름을 <데이터셋 번호>.csv로 둔다.
다시 만들면 관리자 화면에서 고친 메뉴는 사라진다.
"""
import csv
import json
import math
import re
import sys
from datetime import date
from pathlib import Path

from pyproj import Transformer

DATASETS = {
    'OA-18662': '서울시 노원구 일반음식점 인허가 정보',
    'OA-18687': '서울시 노원구 휴게음식점 인허가 정보',
    'OA-18412': '서울시 노원구 제과점영업 인허가 정보',
}
RADIUS_M = 1000
# 인허가 자료에서 '화랑로 621'(서울여자대학교)에 붙은 좌표. 거리 기준점이자 캠퍼스 대표 지점이다.
CENTER = {'lat': 37.627773, 'lng': 127.090488}

# 인허가 자료의 좌표계: 보정된 중부원점 TM(EPSG:5174) → WGS84
to_wgs84 = Transformer.from_crs(
    '+proj=tmerc +lat_0=38 +lon_0=127.0028902777778 +k=1 +x_0=200000 +y_0=500000 +ellps=bessel '
    '+towgs84=-115.80,474.99,674.11,1.16,-2.31,-1.63,6.43 +units=m',
    'EPSG:4326',
    always_xy=True,
)

# 건물 위치는 OpenStreetMap에 그려진 건물의 중심을 눈으로 읽은 값(오차 약 20m)
BUILDINGS = {
    '50주년기념관': {'lat': 37.626205, 'lng': 127.093095},
    '학생누리관': {'lat': 37.628644, 'lng': 127.090595},
    '중앙도서관': {'lat': 37.628304, 'lng': 127.091249},
    '샬롬하우스': {'lat': 37.628474, 'lng': 127.088771},
    '대강당': None,  # OpenStreetMap에 건물 이름이 없어 위치를 확인하지 못함
}
SCHOOL_NOTICE = '2026학년도 2학기 교내복지시설 안내(2026.08.31)'
# (id, 이름, 유형, 업종, 건물, 층, 2학기 운영시간)
CAMPUS = [
    ('swu-faculty', '교직원식당', 'restaurant', '구내식당', '50주년기념관', '1층', '11:30~13:30'),
    ('swu-gamtan', '감탄떡볶이', 'restaurant', '분식', '50주년기념관', '1층', '10:00~18:00'),
    ('swu-onigiri', '오니기리와이규동', 'restaurant', '일식', '50주년기념관', '1층', '10:30~18:00'),
    ('swu-tlj', '뚜레쥬르', 'cafe', '제과점', '50주년기념관', '1층', '07:00~18:00'),
    ('swu-cafe-ing', '카페 ING', 'cafe', '커피숍', '50주년기념관', '1층', '08:00~19:00'),
    ('swu-dictionary', '카페딕셔너리', 'cafe', '커피숍', '중앙도서관', '1층', '08:00~19:00'),
    ('swu-ettang', '에땅', 'restaurant', '일반조리판매', '학생누리관', 'B1층', '08:30~17:30'),
    ('swu-poini', '포아이니 (구시아 푸드코트)', 'restaurant', '푸드코트', '학생누리관', 'B1층', '10:00~19:00'),
    ('swu-tokyoya', '도쿄야 (구시아 푸드코트)', 'restaurant', '푸드코트', '학생누리관', 'B1층', '10:00~19:00'),
    ('swu-bibigogo', '비비고고 (구시아 푸드코트)', 'restaurant', '푸드코트', '학생누리관', 'B1층', '10:00~19:00'),
    ('swu-katsu', '경성카츠 (구시아 푸드코트)', 'restaurant', '푸드코트', '학생누리관', 'B1층', '10:00~19:00'),
    ('swu-quiznos', '퀴즈노스', 'restaurant', '샌드위치', '학생누리관', '1층', '08:00~18:00'),
    ('swu-gongcha', '공차', 'cafe', '커피숍', '학생누리관', '1층', '08:00~18:00'),
    ('swu-compose', '컴포즈커피', 'cafe', '커피숍', '학생누리관', '1층', '08:00~18:00'),
    ('swu-chubap', '츄밥', 'restaurant', '한식', '학생누리관', '1층', '10:00~17:30'),
    ('swu-dosirak', '더큰도시락', 'restaurant', '도시락', '학생누리관', '1층', '10:00~18:00'),
    ('swu-burger-ing', '버거ING', 'restaurant', '패스트푸드', '학생누리관', '1층', '10:00~18:00'),
    ('swu-dorm', '기숙사식당', 'restaurant', '구내식당', '샬롬하우스', '1층', '07:30~09:00, 11:00~13:30, 17:10~18:30'),
    ('swu-pandorothy', '카페 팬도로시', 'cafe', '커피숍', '대강당', 'B1층', '08:30~19:00'),
]

# 식당으로 보기 어렵거나 일반 이용이 어려운 곳
EXCLUDED_KINDS = {'편의점', '푸드트럭'}
EXCLUDED_NAMES = re.compile(
    r'코리아세븐|상조회|장례식장|pc방|키즈카페|하이렉스파|노원기차마을|파리바게뜨 (생도점|충무점|화랑회관)$|^지아$', re.I)
CAFE_KINDS = {'커피숍', '제과점영업', '아이스크림', '전통찻집', '다방'}
# 업태가 '기타'로 등록됐지만 상호로 카페임을 알 수 있는 곳
CAFE_NAMES = re.compile(r'커피|쥬씨')

# 본사 발표를 보도한 기사에서 확인한 가격. 매장별 실제 가격이 아니다.
MEGA_2025 = ('본사 발표 2025.03', 'https://www.seoulfn.com/news/articleView.html?idxno=552877')
MEGA_2026 = ('본사 발표 2026.06', 'https://mobile.busan.com/view/busan/view.php?code=2026060411104938377')
BK_2026 = ('본사 발표 2026.02', 'https://www.mt.co.kr/living/2026/02/10/2026021008352012626')
COMPOSE_2025 = ('본사 발표 2025.02', 'https://www.4th.kr/news/articleView.html?idxno=2078271')
PRICES = {
    '메가엠지씨커피': [
        ('아메리카노 (HOT)', 1700, MEGA_2025),
        ('아이스 아메리카노', 2000, MEGA_2025),
        ('메가리카노', 3300, MEGA_2025),
        ('할메가커피', 2300, MEGA_2026),
        ('왕할메가커피', 3400, MEGA_2026),
        ('할메가미숫커피', 3100, MEGA_2026),
    ],
    '버거킹': [('와퍼', 7400, BK_2026), ('와퍼 주니어', 5000, BK_2026), ('프렌치프라이', 2300, BK_2026)],
    '컴포즈커피': [
        ('아이스 아메리카노', 1800, COMPOSE_2025),
        ('디카페인 아이스 아메리카노', 2800, COMPOSE_2025),
    ],
}

# 네이버 지도의 '구시아푸드마켓 서울여대 누리관' 메뉴 화면 캡처(팀 제공)를 보고 옮긴 가격
GUSIA = ('네이버 지도 메뉴 2026.12', 'https://map.naver.com/p/search/%EA%B5%AC%EC%8B%9C%EC%95%84%ED%91%B8%EB%93%9C%EB%A7%88%EC%BC%93%20%EC%84%9C%EC%9A%B8%EC%97%AC%EB%8C%80')
GUSIA_MENUS = {
    '포아이니': {
        '차돌양지쌀국수': 7500, '매운 차돌양지쌀국수': 7900, '직화구이 쌀국수': 8900, '매운 직화구이 쌀국수': 8900,
        '곱창쌀국수': 9500, '매운 곱창쌀국수': 9500, '마라쌀국수': 8500, '마라곱창쌀국수': 9500,
        '똠양꿍쌀국수': 7900, '토마토해장쌀국수': 8500, '치킨퐁쌀국수': 8500, '해물짬뽕쌀국수': 8900,
        '새우완탕면쌀국수': 8500, '육쌈비빔냉쌀국수': 8500, '육쌈물냉쌀국수': 8500,
        '면덕후쌀국수(고기빼고면많이)': 6400, '면덕후쌀국수+짜조 1pcs': 8500, '면덕후쌀국수+가라아게 3pcs': 8500,
        '차돌양지짜조세트': 9500, '차돌양지가라아게세트': 9500, '포아이니팟타이': 8500, '쉬림프미고랭(팟타이)': 8500,
        '포아이니볶음밥': 8500, '쉬림프 나시고랭 볶음밥': 8500, '1인분짜': 9000,
        '짜조': 5000, '바사삭가라아게': 4500, '고구마스프링롤': 3500,
    },
    '도쿄야': {
        '가정식 도쿄함바그': 8900, '우아한 크림함바그': 8900, '우아한 로제함바그': 8900, 'SO~HOT 함바그': 8900,
        '59오므라이스': 5900, '도쿄야오므라이스': 6900, '베이컨크림오므라이스': 7400, '베이컨로제오므라이스': 7400,
        '돈코츠라멘': 7400, '카라이돈코츠라멘': 7900, '쇼유라멘': 7400, '네기라멘': 5900,
        '제육덮밥': 4900, '치킨마요': 4900, '스팸마요': 4900, '불닭덮밥': 5900, '치즈불닭덮밥': 6400,
        '타코야끼오리지널': 4500, '매콤타코야끼': 4500, '매콤치즈타코야끼': 4500, '갈릭디핑타코야끼': 4500,
        '치즈타코야끼': 4500, '로제떡볶이': 6500,
    },
    '비비고고': {
        '우삼겹 마늘쫑 비빔밥': 8400, '육회비빔밥': 7900, '오색비빔밥': 6400, '꼬막비빔밥': 6900, '돌솥비빔밥': 7400,
        '매콤돈불비빔밥': 6900, '소불고기비빔밥': 7900, '우삼겹순두부': 7400, '스팸순두부': 7400,
        '우삼겹된장찌개': 6900, '된장술밥': 6900,
    },
    '경성카츠': {
        '통등심돈카츠': 7400, '매운돈카츠': 7900, '샐러드치킨카츠': 8900, '샐러드돈카츠': 8900, '고구마치즈돈카츠': 8400,
        '치즈돈카츠': 8900, '수제치즈카츠': 9400, '왕돈카츠': 8900, '카레라이스': 5400, '돈카츠(1/2)카레라이스': 7400,
        '치킨카레라이스': 6900, '꼬치어묵우동': 4900, '새우튀김우동': 5400, '어튀냉모밀': 5400, '어튀비빔모밀': 5900,
        '얼큰우동': 5400, '새우튀김카레우동': 6900, '통등심돈카츠+미니 냉모밀 set': 9900, '통등심돈카츠+미니 우동 set': 9900,
        '통등심돈카츠+미니얼큰우동': 9900,
    },
}
PRICES.update({corner: [(name, price, GUSIA) for name, price in menus.items()] for corner, menus in GUSIA_MENUS.items()})

# 네이버 지도의 '더큰도시락 서울여대점' 메뉴 화면 캡처(팀 제공). 화면에 '최근 업데이트 26.03.02'로 적혀 있다.
DOSIRAK = ('네이버 지도 메뉴 2026.03', 'https://map.naver.com/p/search/%EB%8D%94%ED%81%B0%EB%8F%84%EC%8B%9C%EB%9D%BD%20%EC%84%9C%EC%9A%B8%EC%97%AC%EB%8C%80%EC%A0%90')
DOSIRAK_MENUS = {
    '더큰정식': 8400, '버섯소불고기비빔밥': 5900, '오채참치비빔밥': 5900, '삼겹살고추장비빔밥': 6900,
    '삼겹살김치볶음밥': 7200, '눈꽃치즈삼겹김치볶음밥': 8100, '눈꽃치즈김치볶음밥': 5600, '대왕김치볶음밥': 5400,
    '대왕치킨마요': 6000, '대왕참치마요': 5800, '대왕스팸마요': 6900,
    '대왕참치마요 + 스팸김치찌개': 9300, '대왕치킨마요 + 스팸김치찌개': 9300,
    '삼겹살추가도시락': 10000, '삼겹살도시락': 6800, '버섯소불고기도시락': 6300, '제육볶음도시락': 5700,
    '양념치킨도시락': 6200, '양돈도시락': 7800, '제치도시락': 7300,
    '돈까스돈부리덮밥': 4800, '믹스동(돈까스+새우)': 5800, '규동': 5000,
    '카레라이스': 5200, '돈가스카레': 7200, '치킨카레': 7000, '뼈다귀해장국': 7500, '육개장': 7000,
    '소떡소떡': 2500, '케이준감자튀김': 2000, '고로케': 2000, '떡꼬치': 1500, '군만두': 1500,
    '세트메뉴(소떡소떡+케이준+콜라)': 3000, '닭다리 한조각': 3200, '미니치킨박스': 7500, '미니새우박스': 6000,
}
PRICES['더큰도시락'] = [(name, price, DOSIRAK) for name, price in DOSIRAK_MENUS.items()]

# 오니기리와이규동 매장 키오스크 사진(팀 제공)을 보고 옮긴 가격. 웹 출처가 없어 링크는 비운다.
KIOSK = ('매장 키오스크 2026.12', None)
KIOSK_SOLD_OUT = ('매장 키오스크 2026.12, 촬영 때 품절', None)
ONIGIRI_BOWLS = {
    '규동': 5900, '계란규동': 6300, '보쌈 규동': 7000, '갈릭규동': 7000, '트리플치즈규동': 7500, '규카레동': 7500,
    '화끈규동(매운맛)': 7000, '화끈부타동(매운맛)': 7500, '부타마요동(매운맛)': 7500, '불닭마요동(매운맛)': 6500,
    '치킨마요동': 6300, '스팸마요동': 6500, '불스팸마요동': 6500, '오징어덮밥': 7500, '차슈데리동': 7300,
    '치킨데리동': 7300, '해물돈부리': 7500, '차돌박이짬뽕밥': 7000, '얼큰해물짬뽕밥': 7000, '육개장': 8000, '소불고기덮밥': 8000,
}
ONIGIRI_SETS = {
    '규동': 7700, '계란규동': 8100, '보쌈 규동': 8800, '갈릭규동': 8800, '트리플치즈규동': 9300, '규카레동': 9300,
    '화끈규동(매운맛)': 8800, '화끈부타동(매운맛)': 9300, '부타마요동(매운맛)': 9300, '불닭마요동(매운맛)': 8300,
    '치킨마요동': 8100, '스팸마요동': 8300, '불스팸마요동': 8300, '오징어덮밥': 9300, '차슈데리동': 9100,
    '치킨데리동': 9100, '해물돈부리': 9300, '차돌박이짬뽕밥': 8800, '얼큰해물짬뽕밥': 8800, '육개장': 9800, '소불고기덮밥': 9800,
}
ONIGIRI_NOODLES = {
    '사누끼우동': 4000, '꼬치어묵우동': 5400, '해물야끼우동': 6900, '치즈야끼우동': 7200, '얼큰해물짬뽕': 7000,
    '차돌박이짬뽕': 7000, '육개장우동': 8000, '냉모밀': 6000, '냉우동': 6000,
}
SOLD_OUT = {'보쌈 규동', '보쌈 규동 + 반우동', '냉모밀', '냉우동'}
PRICES['오니기리와이규동'] = [
    (name, price, KIOSK_SOLD_OUT if name in SOLD_OUT else KIOSK)
    for name, price in {**ONIGIRI_BOWLS, **{f'{name} + 반우동': price for name, price in ONIGIRI_SETS.items()}, **ONIGIRI_NOODLES}.items()
]
# 메뉴 사진: {상호: {메뉴명: public/menu-images 안의 파일 이름}}
IMAGES = json.loads((Path(__file__).parent / 'menu-images.json').read_text(encoding='utf-8'))
# 메뉴 캡처나 사진을 받은 곳. CSV 없이 실행하면 이 식당만 만든다.
CAPTURED = (*GUSIA_MENUS, '더큰도시락', '오니기리와이규동')


def menus_for(restaurant_id, name):
    items = next((v for brand, v in PRICES.items() if name.startswith(brand)), [])
    images = next((v for brand, v in IMAGES.items() if name.startswith(brand)), {})
    return [
        {'id': f'{restaurant_id}-m{i}', 'name': menu, 'price': price, **({'image': images[menu]} if menu in images else {}), 'priceNote': note, **({'sourceUrl': url} if url else {})}
        for i, (menu, price, (note, url)) in enumerate(items, 1)
    ]


def distance_m(a, b):
    """src/services/DistanceService.ts와 같은 하버사인 계산"""
    d_lat, d_lng = math.radians(b['lat'] - a['lat']), math.radians(b['lng'] - a['lng'])
    h = math.sin(d_lat / 2) ** 2 + math.cos(math.radians(a['lat'])) * math.cos(math.radians(b['lat'])) * math.sin(d_lng / 2) ** 2
    return 2 * 6_371_000 * math.asin(math.sqrt(h))


def entry(rid, name, kind, area, location, category, address, hours_note, menus):
    return {
        'id': rid, 'name': name, 'type': kind, 'area': area, 'rating': None, 'location': location, 'hours': None,
        'category': category, 'address': address, **({'hoursNote': hours_note} if hours_note else {}), 'menus': menus,
    }


def off_campus(folder):
    found, as_of = {}, ''
    for dataset in DATASETS:
        with open(folder / f'{dataset}.csv', encoding='cp949', errors='replace', newline='') as file:
            for row in csv.DictReader(file):
                as_of = max(as_of, row['데이터갱신일자'][:10])
                x, y = row['좌표정보(X)'].strip(), row['좌표정보(Y)'].strip()
                name, kind, road = row['사업장명'].strip(), row['업태구분명'].strip(), row['도로명주소'].strip()
                if row['상세영업상태명'].strip() != '영업' or not (x and y and road):
                    continue
                if kind in EXCLUDED_KINDS or EXCLUDED_NAMES.search(name) or '화랑로 621' in road:
                    continue
                lng, lat = to_wgs84.transform(float(x), float(y))
                location = {'lat': round(lat, 6), 'lng': round(lng, 6)}
                if distance_m(CENTER, location) > RADIUS_M:
                    continue
                rid = row['관리번호'].strip().lower()
                is_cafe = kind in CAFE_KINDS or bool(CAFE_NAMES.search(name))
                address = re.sub(r'\s*\([^()]*\)?\s*$', '', road.replace('서울특별시 ', ''))
                category = {'제과점영업': '제과점'}.get(kind, kind)
                found.setdefault((name, address), entry(
                    rid, name, 'cafe' if is_cafe else 'restaurant', 'outside', location,
                    category or '기타', address, None, menus_for(rid, name)))
    return sorted(found.values(), key=lambda r: (distance_m(CENTER, r['location']), r['name'])), as_of


def main():
    # CSV 폴더가 없으면 메뉴 자료를 받은 식당만, 있으면 교내와 교외 전체를 만든다.
    everything = len(sys.argv) > 1
    outside, as_of = off_campus(Path(sys.argv[1])) if everything else ([], None)
    inside = [
        entry(rid, name, kind, 'inside', BUILDINGS[building], category, f'서울여자대학교 {building} {floor}',
              f'2026학년도 2학기 학교 안내: {hours}. 방학 중 운영시간은 확인하지 못했어요.', menus_for(rid, name))
        for rid, name, kind, category, building, floor, hours in CAMPUS
        if everything or name.startswith(CAPTURED)
    ]
    source = f'서울여자대학교 {SCHOOL_NOTICE}, 네이버 지도 메뉴(구시아 2026.12, 더큰도시락 2026.03), 오니기리와이규동 매장 키오스크(2026.12)'
    if everything:
        source += f', 서울 열린데이터광장 노원구 인허가 정보({as_of} 기준)'
        notice = (
            f'교내는 학교 공지(2026.08.31), 교외는 {as_of.replace("-", ".")} 기준 인허가 자료에 영업 중으로 등록된 곳이에요. '
            '폐업 신고가 늦어 이미 문을 닫은 곳이 있을 수 있어요. '
            '메뉴와 가격은 학생누리관 구시아 푸드코트(네이버 지도 메뉴, 2026.12), 더큰도시락(네이버 지도 메뉴, 2026.03), 오니기리와이규동(매장 키오스크, 2026.12)과 본사 발표를 확인한 일부 프랜차이즈만 있고, '
        )
    else:
        notice = (
            '지금은 서울여자대학교 학생누리관의 구시아 푸드코트 4개 코너와 더큰도시락, 50주년기념관의 오니기리와이규동만 보여줘요. '
            '오니기리와이규동의 메뉴와 가격은 2026년 12월에 받은 매장 키오스크 사진을, 나머지는 네이버 지도 메뉴(구시아는 2026년 12월 확인, 더큰도시락은 2026년 3월 2일 업데이트)를 옮겼어요. 지금 매장과 다를 수 있어요. '
        )
    catalog = {
        'meta': {
            'isDemo': False,
            'source': source,
            'updatedAt': date.today().isoformat(),
            'notice': notice + '별점과 현재 영업시간은 믿을 만한 공개 자료가 없어 비워 두었어요.',
            'sources': [
                {'name': f'서울여자대학교 {SCHOOL_NOTICE}', 'url': 'https://www.swu.ac.kr/bbs/swu/68/138239/artclView.do'},
                {'name': '구시아 푸드코트 메뉴: 네이버 지도(2026.12)', 'url': GUSIA[1]},
                {'name': '더큰도시락 메뉴: 네이버 지도(2026.03.02 업데이트)', 'url': DOSIRAK[1]},
                *({'name': name, 'url': f'https://data.seoul.go.kr/dataList/{key}/S/1/datasetView.do'}
                  for key, name in DATASETS.items() if everything),
                {'name': '교내 건물 위치: OpenStreetMap 기여자', 'url': 'https://www.openstreetmap.org/copyright'},
            ],
        },
        'campus': {'name': '서울여자대학교', 'center': CENTER, **({'radiusM': RADIUS_M} if everything else {})},
        'restaurants': inside + outside,
    }
    target = Path(__file__).resolve().parent.parent / 'data' / 'restaurants.json'
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'교내 {len(inside)}곳, 교외 {len(outside)}곳')


if __name__ == '__main__':
    main()
