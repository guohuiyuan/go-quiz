"""Build the author-facing XLSX template with openpyxl 3.1."""

from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.comments import Comment

ROOT = Path(__file__).resolve().parents[1]
headers = [
    "题型",
    "题干",
    "答案",
    "选项A",
    "选项B",
    "选项C",
    "选项D",
    "解析",
    "章节",
    "知识点",
    "难度分",
    "试卷",
    "篇目",
    "材料",
    "音频文件",
    "听力原文",
    "分值",
    "题号",
    "选项E",
    "选项F",
    "选项G",
    "选项H",
    "更多选项",
    "资料出处",
]
widths = [
    14,
    42,
    21,
    19,
    19,
    19,
    19,
    44,
    19,
    24,
    12,
    20,
    23,
    46,
    26,
    46,
    10,
    18,
    17,
    17,
    17,
    17,
    32,
    40,
]
kinds = "单选,多选,判断,填空,简答,解答,计算,证明,写作,材料分析,翻译,作图,开放题"
examples = [
    [
        "单选",
        "下列哪一项是质数？",
        "B",
        "9",
        "13",
        "15",
        "21",
        "13 的正因数只有 1 和它本身。",
        "数学",
        "质数,因数",
        1100,
        "练习一",
    ],
    [
        "多选",
        "请选择所有偶数。",
        "AC",
        "2",
        "5",
        "8",
        "11",
        "2 和 8 能被 2 整除。",
        "数学",
        "奇偶性",
        1000,
    ],
    [
        "判断",
        "空集是任何集合的子集。",
        "对",
        "",
        "",
        "",
        "",
        "空集不存在不属于目标集合的元素。",
        "离散数学",
        "子集",
        1200,
    ],
    [
        "填空",
        "水的化学式为____，二氧化碳的化学式为____。",
        "H2O|H₂O;CO2|CO₂",
        "",
        "",
        "",
        "",
        "分号区分两个空，竖线区分同一空的不同写法。",
        "化学",
        "化学式",
    ],
    [
        "简答",
        "为什么要为数据库建立索引？",
        "加快特定查询的检索速度。",
        "",
        "",
        "",
        "",
        "合适的索引可以减少需要扫描的数据量。",
        "数据库",
        "索引",
        1400,
    ],
    [
        "单选",
        "Why does the library close early?",
        "B",
        "A holiday",
        "Repairs",
        "A meeting",
        "",
        "because of 引出原因。",
        "听力",
        "细节理解",
        1200,
        "校园英语",
        "通知",
        "",
        "图书馆.mp3",
        "The library will close early because of repairs.",
        2,
        "notice-1",
    ],
    [
        "单选",
        "Where was the key?",
        "A",
        "On the desk",
        "By the door",
        "",
        "",
        "原文第一句交代了位置。",
        "阅读",
        "信息定位",
        1200,
        "校园英语",
        "Lost and found",
        "The key was on the desk. Mia put it in her bag.",
    ],
]
book = Workbook()
book.remove(book.active)
green = "214F44"
ink = "193C36"


def cell(ws, r, c, value, bg, color=ink, bold=False, size=11, align="left"):
    x = ws.cell(r, c, value)
    x.font = Font(name="Microsoft YaHei", size=size, bold=bold, color=color)
    x.fill = PatternFill("solid", fgColor=bg)
    x.alignment = Alignment(
        horizontal=align, vertical="center", wrap_text=True, indent=int(align == "left")
    )
    return x


def band(ws, r, start, end, text, bg, color="FFFFFF", size=11):
    ws.merge_cells(start_row=r, end_row=r, start_column=start, end_column=end)
    cell(ws, r, start, text, bg, ink if r == 2 else color, True, size)


for name in ["题目", "示例"]:
    ws = book.create_sheet(name)
    ws.sheet_view.showGridLines = False
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.sheet_properties.tabColor = green if name == "题目" else "CF8538"
    ws.freeze_panes = "C4"
    ws.sheet_view.zoomScale = 85
    for i, width in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = width
    ws.row_dimensions[1].height = 37
    ws.row_dimensions[2].height = 30
    ws.row_dimensions[3].height = 29
    band(
        ws,
        1,
        1,
        7,
        "知晴   /   "
        + ("我的题库" if name == "题目" else "填写示例     ·     本页不会导入"),
        green,
        size=16,
    )
    band(
        ws,
        2,
        1,
        7,
        "从第 4 行开始，每行一道题。用下拉框选择题型，填题干、答案及适用的选项。右侧可填解析、知识点和听力。",
        "E2EFE8",
    )
    for start, end, heading, help_text in [
        (8, 11, "01    讲解与分类", "多个知识点用逗号隔开。难度分留空按 1500 处理。"),
        (12, 14, "02    试卷与篇目", "多题共用材料时，在这些行填相同的篇目与材料。"),
        (
            15,
            18,
            "03    录音与计分",
            "在 O 列填写内置录音名。多题共用时复制同一个文件名。",
        ),
        (
            19,
            23,
            "04    扩展选项",
            "多于 8 个选项时，I 至 Z 在「更多选项」列按顺序每行一个。",
        ),
    ]:
        band(ws, 1, start, end, heading, "335D65", size=13)
        band(ws, 2, start, end, help_text, "E6F1F2")
    cell(ws, 1, 24, "05    资料出处", "335D65", "FFFFFF", True, 13)
    cell(ws, 2, 24, "选填原始 PDF、截图或卷册名称。", "E6F1F2")
    for i, h in enumerate(headers, 1):
        x = cell(
            ws,
            3,
            i,
            h,
            "AE5925" if i < 4 else "387164" if i < 8 else "40626C",
            "FFFFFF",
            True,
            11,
            "center",
        )
        x.comment = Comment(
            {
                "题型": "从下拉菜单选择。听力也按答题方式选题型。",
                "题干": "必填。单元格内可用 Alt + Enter 换行。",
                "答案": "单选 B，多选 AC，判断 对或错。填空用分号分空、竖线分同义答案。",
                "音频文件": "填写表内录音名，例如 校园.mp3。多段用 | 隔开。参见「填写说明」。",
                "题号": "选填。使用英文字母、数字、下划线或短横线，首字符必须是英文或数字。",
                "资料出处": "原题资料的文件名，例如 数学七年级上册.pdf。同一本资料请统一名称，页码可填在试卷列。",
                "更多选项": "从 I 开始，每行一个，不加选项字母。",
            }.get(h, "选填。有选择项时请从 A 开始连续填写。"),
            "知晴",
        )
    for r in range(4, 104 if name == "题目" else 4 + len(examples)):
        row = [] if name == "题目" else examples[r - 4]
        ws.row_dimensions[r].height = 42 if name == "题目" else 72
        for i in range(1, len(headers) + 1):
            x = cell(
                ws,
                r,
                i,
                row[i - 1] if i <= len(row) else None,
                "FFFFFF" if r % 2 else "F3F8F6",
                align="center" if i in [1, 3, 11, 17] else "left",
            )
            x.border = Border(
                bottom=Side(style="thin", color="D6E4DE"),
                right=Side(style="thin", color="DDE9E5"),
            )
            x.number_format = "General" if i in [11, 17] else "@"
    for col, kind, a, b, msg in [
        ("A", "list", '"' + kinds + '"', None, "请从下拉列表选择题型"),
        ("K", "whole", "800", "4000", "难度分应为 800 至 4000 的整数"),
        ("Q", "decimal", "0.001", "1000", "分值应大于 0 且不超过 1000"),
    ]:
        v = DataValidation(
            type=kind,
            formula1=a,
            formula2=b,
            allow_blank=True,
            showErrorMessage=True,
            errorTitle="请检查填写内容",
            error=msg,
        )
        if b:
            v.operator = "between"
        ws.add_data_validation(v)
        v.add(col + "4:" + col + "10003")
    ws.auto_filter.ref = "A3:X" + str(ws.max_row)
    ws.sheet_view.tabSelected = name == "题目"

ws = book.create_sheet("填写说明")
ws.sheet_view.showGridLines = False
ws.sheet_properties.tabColor = "508094"
ws.column_dimensions["A"].width = 23
ws.column_dimensions["B"].width = 94
band(ws, 1, 1, 2, "知晴   /   用 Excel 制作题库", green, size=16)
ws.row_dimensions[1].height = 42
for i, (k, v) in enumerate(
    [
        (
            "01   录入",
            "只导入「题目」页，第 3 行为表头。第 4 行起填写，空行跳过。可复制「示例」的内容并粘贴为值。X 列可填写资料出处。请勿合并题目单元格或使用公式。",
        ),
        (
            "02   选择题",
            "填写题型、题干、答案和连续选项。单选用一个字母，多选用多个字母。判断题写对或错，不需要填写选项。",
        ),
        (
            "03   文字题",
            "填空题以分号分空，同一空用 | 分隔等价答案。其余文字题填参考答案，答完可自评。数字、日期、公式请用文本格式保存。",
        ),
        (
            "04   听力",
            "在 Windows 把 MP3、WAV、OGG 或 M4A 拖到知晴程序图标，在录音旁生成含录音的表格。O 列自动填好文件名，共用时复制它。也可以在 Excel 插入文件对象（不链接），在 O 列填文件名。",
        ),
        (
            "05   图片",
            "在题干、选项 A 至 H、材料或解析所在单元格插入 PNG 或 JPG 图片。浮动图片的左上角须落在目标单元格内。图片会跟在文字后面，单张不超过 1600 万像素。",
        ),
        (
            "06   组织与计分",
            "章节默认综合，多个知识点用逗号隔开。难度分是 800 至 4000 的整数，默认 1500。每题分值默认 1。相同试卷、章节和篇目的题目可整篇练习。",
        ),
        (
            "07   导入",
            "保存为 .xlsx。在知晴选择「导入题库 → Excel 建库」，只选择这一个表格。按行号修正错误，核对预览后创建题库。每次最多 10000 行。",
        ),
        (
            "08   整理与更新",
            "题号可留空，程序按内容生成。若希望后续改题时保留原题标识，请填写稳定且唯一的题号。请自行核对资料来源和许可。",
        ),
    ],
    2,
):
    ws.row_dimensions[i].height = 64
    cell(ws, i, 1, k, "DCEDE6", green, True)
    cell(ws, i, 2, v, "F2F7F4" if i % 2 == 0 else "FFFFFF")
book.save(ROOT / "quiz-template.xlsx")
