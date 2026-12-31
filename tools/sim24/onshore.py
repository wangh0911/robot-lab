"""China sales channels for the imported-brand candidates in D24.10.
Public pages reviewed for combinations of model, suffix, ordering code & channel.
This offline map never contacts a seller and does not claim any stock.
"""
from decimal import Decimal
from urllib.parse import urlsplit

# One exact row per product, not per URL. Unfamiliar links fail until reviewed.
shop = "境内型号页"
ask = "系列待询"
spare = "仅作备选"
market = "item.szlcsc.com"
cn = {
    "CTL": ("LM393P", "C5209", "PDIP-8", ["CTLQ", "CTLM"]),
    "DRV": ("TC4420CPA", "C48733", "PDIP-8 非反相", ["DRVQ"]),
    "REF": ("TL431BCLP", "C1575567", "TO-92-3", []),
    "SW": ("IRF3205PBF", "C2561", "TO-220AB", []),
    "F10": ("0251010.NRT1JL", "C3166108", "轴向 10 A", []),
    "F5": ("0251005.NAT1L", "C1519282", "轴向 5 A", []),
    "F3": ("0251003.NRT1L", "C178928", "轴向 3 A", []),
    "CAP": ("35YXJ1000M12.5X20", "C88743", "Φ12.5 × 20 mm", []),
    "ADC": ("ADS1115IDGSR", "C37593", "VSSOP-10", []),
    "PWM": ("PCA9685PW,118", "C2678753", "TSSOP-28", []),
    "INA": ("INA180B1IDBVR", "C544664", "SOT-23-5", []),
    "ZH": ("ZHR-4", "C160377", "1.5 mm 4P 胶壳", []),
    "MAG": ("AS5600-ASOT", "C499458", "SOIC-8", []),
    "MICRO": ("D2F-01L-D", "C2734471", "带杆微动", []),
    "AMP": ("PAM8302AASCR", "C113367", "MSOP-8", []),
}
# Link number on the domestic storefront, separate from the merchant's part ID.
sku_pages = dict(zip(cn, [5630,49741,1666381,2938,3728045,1610079,190321,89923,
                          38573,2770670,565315,171757,511984,2850640,114602], strict=True))
other = {
    "DRV110Q": ("DRV110PWR", "595-DRV110PWR", "TSSOP-8", ["DRV110"], shop, "www.mouser.cn"),
    "E180": ("E180 0.200 mm", "待问分装", "Grade 1", [], ask, "www.elektrisola.com"),
    "CABLE": ("CF240", "待定芯数", "运动信号线", [], ask, "www.igus.cn"),
    "B69I": ("6900-2RS", "234-6979", "10 × 22 × 6 mm", [], spare, "www.rsonline.cn"),
    "LEESPR": ("定制压簧", "按图", "丝径 0.40 mm", [], spare, "www.leespring.cn"),
}
alt = {"CTLQ": "www.digikey.cn", "DRVQ": "www.digikey.cn",
       "CTLM": "www.mouser.cn", "DRV110": "www.ti.com.cn"}


def review(domestic, prices, save):
    evidence = {row[0]: row for row in domestic[1:]}
    foreign = {k for k, r in evidence.items() if r[2] == "进口品牌" and r[4] != "资料与规则"}
    assert set(cn) | set(other) | set(alt) == foreign
    assert {k for k in alt} == {x for r in list(cn.values())+list(other.values()) for x in r[3]}
    out = [["项号", "型号或系列", "供货依据", "国内渠道", "商品编号", "规格", "主索引", "同型号索引",
            "中位标价索引", "页面单价元", "核对要求", "国内入口", "第二入口", "第三入口", "库存交期", "采购"]]
    for code, info in {**cn, **other}.items():
        name, number, case, cross, *extra = info
        role, host = extra or [shop, market]
        ids = [code, *cross]
        row = evidence[code]
        assert row[5] and (name in row[1] or code in {"LEESPR","E180","CABLE"}), code
        for i in ids:
            data = evidence[i]
            url = urlsplit(data[8])
            assert url.scheme == "https" and url.hostname == (host if i == code else alt[i]), i
            assert data[5] == row[5] and data[4] not in ("资料与规则","排除或反例","供货未核"), i
            if i != code:
                assert name in data[1] and name in data[8], i
            if i in sku_pages:
                assert url.path == f"/{sku_pages[i]}.html", i
        priced = [r for r in prices if r[1] in ids]
        assert len(priced) <= 1
        if priced:
            chosen = priced[0]
            assert role == shop and Decimal(chosen[3]) == Decimal(evidence[chosen[1]][6])
            ref, price = chosen[1], chosen[3]
        else:
            ref, price = "", ""
        links = [evidence[k][8] for k in ids]
        out.append([row[5], name, role, row[3], number, case, code, " ".join(cross),
                    ref, price, row[7], *links, *([""] * (3-len(links))), "未核实", "未下单"])
    out[1:] = sorted(out[1:], key=lambda r: ([shop,ask,spare].index(r[2]), r[0], r[1]))
    save("imports.csv", out)

    # Amounts using this project's existing budget quantities. Never add freight
    # threshold differences to allocated material, or combine two vendors' orders.
    scenarios = [["国内渠道", "预算项号", "已计入元", "门槛元", "规则性质", "距门槛元",
                  "另占资金元", "规则来源", "说明"]]
    for vendor, codes, kind, link, note in [
        ("得捷中国",["CTLQ","DRVQ","FLY"],"最低订购额","DGM","未满时先核同料号国内小单，保留未达额的资金情景。进口由渠道办理。"),
        ("贸泽中国",["MCU","DRV110Q"],"含税免运费","MSHIP","不假设额外采购。运费依实际交付核算，已预留在主表第50项。")
    ]:
        lines = [r for r in prices if r[1] in codes]
        assert sorted(r[1] for r in lines) == sorted(codes)
        amount = sum(Decimal(r[4]) for r in lines)
        delta = max(Decimal(0), Decimal(300)-amount)
        scenarios.append([vendor," ".join(r[0] for r in lines),amount,300,kind,delta,
                          delta if link=="DGM" else 0,evidence[link][-1],note])
    save("vendor-orders.csv", scenarios)
