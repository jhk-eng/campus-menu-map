#!/usr/bin/env python3
"""공개 자료로 data/restaurants.json을 다시 만든다. (필요: pip install pyproj)

사용법: python3 scripts/build_catalog.py <인허가 CSV 폴더>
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


def menus_for(restaurant_id, name):
    items = next((v for brand, v in PRICES.items() if name.startswith(brand)), [])
    return [
        {'id': f'{restaurant_id}-m{i}', 'name': menu, 'price': price, 'priceNote': note, 'sourceUrl': url}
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
    outside, as_of = off_campus(Path(sys.argv[1]))
    inside = [
        entry(rid, name, kind, 'inside', BUILDINGS[building], category, f'서울여자대학교 {building} {floor}',
              f'2026학년도 2학기 학교 안내: {hours}. 방학 중 운영시간은 확인하지 못했어요.', menus_for(rid, name))
        for rid, name, kind, category, building, floor, hours in CAMPUS
    ]
    catalog = {
        'meta': {
            'isDemo': False,
            'source': f'서울여자대학교 {SCHOOL_NOTICE}, 서울 열린데이터광장 노원구 인허가 정보({as_of} 기준)',
            'updatedAt': date.today().isoformat(),
            'notice': (
                f'교내는 학교 공지(2026.08.31), 교외는 {as_of.replace("-", ".")} 기준 인허가 자료에 영업 중으로 등록된 곳이에요. '
                '폐업 신고가 늦어 이미 문을 닫은 곳이 있을 수 있어요. '
                '메뉴와 가격은 본사 발표를 확인한 일부 프랜차이즈만 있고, 별점과 현재 영업시간은 믿을 만한 공개 자료가 없어 비워 두었어요.'
            ),
            'sources': [
                {'name': f'서울여자대학교 {SCHOOL_NOTICE}', 'url': 'https://www.swu.ac.kr/bbs/swu/68/138239/artclView.do'},
                *({'name': name, 'url': f'https://data.seoul.go.kr/dataList/{key}/S/1/datasetView.do'} for key, name in DATASETS.items()),
                {'name': '교내 건물 위치: OpenStreetMap 기여자', 'url': 'https://www.openstreetmap.org/copyright'},
            ],
        },
        'campus': {'name': '서울여자대학교', 'center': CENTER, 'radiusM': RADIUS_M},
        'restaurants': inside + outside,
    }
    target = Path(__file__).resolve().parent.parent / 'data' / 'restaurants.json'
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'교내 {len(inside)}곳, 교외 {len(outside)}곳, 인허가 기준일 {as_of}')


if __name__ == '__main__':
    main()
