# 规格书获取与核对链路（探针结论）

日期：2026-12-04　环境：嘉立创EDA专业版 4.1.93（HALF_OFFLINE，headless）＋ Python 3.13.18

## 结论

能做到「程序化拿到对的那份手册 → 校验身份 → 参数指到页码」，且被动件的参数本来就存器件库，手册依赖比预期小一半。

## 三条链路，两条是假的

| 路径 | 实测 | 结论 |
|---|---|---|
| `https://www.lcsc.com/datasheet/C6186.pdf` | 200，10 KB，正文是 HTML | 后缀是 .pdf 的落地页，别用 |
| `https://datasheet.lcsc.com/` | 200，64 B | 占位页 |
| `Datasheet` 页 → `atta.szlcsc.com/**/*.pdf` | 200，95 KB 真 PDF | 唯一稳的活路 |

活路是两跳：

```
otherProperty.Datasheet  →  https://item.szlcsc.com/datasheet/AMS1117-3.3/6652.html
正则抽 atta 直链          →  https://atta.szlcsc.com/upload/public/pdf/source/20180727/C6186_....pdf
下载 + pypdf 抽文本        →  按页切片，参数带页码
```

## 反直觉发现：被动件手册是「系列手册」

C14663（100nF 50V X7R 0603）下到的是 YAGEO 通用规格书：29 页，*Surface-Mount Ceramic Multilayer Capacitors, Class 2 X7R, 6.3 V to 250 V, 100 pF to 47 µF*。
里面没有「100nF 50V」这一行。

**推论**：阻容的耐压/精度/温度特性只能信库字段；只有 IC 必须读手册。窄域（电池供电传感节点）全板真要读手册的只有 2–3 颗。

## 符号坑

`θja` 直接搜 `ja` 命中 0（下标被拆成独立字符），必须先用 `Thermal Resistance` 定位再取邻接数值。

## 身份校验四要素

`C 号 → MPN → 制造商 → 封装`；PDF 首页命不中 MPN 与厂商名，就标「手册不符，拒用」。
