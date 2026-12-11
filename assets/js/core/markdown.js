/* Безопасный мини-рендерер Markdown для ответов ИИ.
 * Сначала экранирует весь HTML, затем размечает: заголовки, списки (в т.ч. вложенные),
 * таблицы, цитаты, блоки кода, разделители, жирный/курсив/код. */
(function () {
  var escapeHtml = Somon.utils.escapeHtml;

  function inline(raw) {
    var codes = [];
    var s = escapeHtml(raw).replace(/`([^`]+)`/g, function (_, c) {
      codes.push(c);
      return "\u0000" + (codes.length - 1) + "\u0000";
    });
    s = s
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/__(.+?)__/g, "<strong>$1</strong>")
      .replace(/(^|[^*\w])\*(?!\s)([^*]+?)\*(?!\*)/g, "$1<em>$2</em>")
      .replace(/~~(.+?)~~/g, "<del>$1</del>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return "<code>" + codes[Number(i)] + "</code>"; });
  }

  var RE = {
    fence: /^\s*```/,
    heading: /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/,
    hr: /^\s{0,3}([-*_])(\s*\1){2,}\s*$/,
    quote: /^\s{0,3}>\s?(.*)$/,
    ul: /^(\s*)[-*+•]\s+(.*)$/,
    ol: /^(\s*)(\d+)[.)]\s+(.*)$/,
    tableSep: /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/
  };

  function splitRow(line) {
    var t = line.trim().replace(/^\|/, "").replace(/\|$/, "");
    return t.split("|").map(function (c) { return c.trim(); });
  }

  function renderList(lines, start) {
    // Собираем элементы списка с учётом отступов (вложенность).
    var html = "", stack = [], i = start;
    function open(type, indent, num) {
      stack.push({ type: type, indent: indent });
      html += type === "ol" && num && num !== 1 ? '<ol start="' + num + '">' : "<" + type + ">";
    }
    function close() { var top = stack.pop(); html += "</li></" + top.type + ">"; }
    function top() { return stack[stack.length - 1]; }

    while (i < lines.length) {
      var line = lines[i], m = line.match(RE.ul), type = "ul", indent, text, num;
      if (m) { indent = m[1].replace(/\t/g, "  ").length; text = m[2]; }
      else if ((m = line.match(RE.ol))) { type = "ol"; indent = m[1].replace(/\t/g, "  ").length; num = Number(m[2]); text = m[3]; }
      else if (line.trim() && stack.length && /^\s{2,}\S/.test(line)) {
        html += "<br>" + inline(line.trim()); i++; continue;      // продолжение пункта
      } else break;

      if (!stack.length) {
        open(type, indent, num);
      } else if (indent > top().indent + 1) {
        open(type, indent, num);                                  // вложенный список внутри текущего пункта
      } else {
        while (stack.length > 1 && indent < top().indent - 1) close();
        if (top().type !== type) { close(); open(type, indent, num); }
        else html += "</li>";
      }
      html += "<li>" + inline(text);
      i++;
      // пустая строка между пунктами не разрывает список
      if (i < lines.length && !lines[i].trim() && i + 1 < lines.length && (RE.ul.test(lines[i + 1]) || RE.ol.test(lines[i + 1]))) i++;
    }
    while (stack.length) close();
    return { html: html, next: i };
  }

  function render(text) {
    var lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
    var out = [], para = [], i = 0;

    function flush() {
      if (para.length) { out.push("<p>" + para.map(inline).join("<br>") + "</p>"); para = []; }
    }

    while (i < lines.length) {
      var line = lines[i], m;

      if (!line.trim()) { flush(); i++; continue; }

      if (RE.fence.test(line)) {
        flush();
        var code = [];
        i++;
        while (i < lines.length && !RE.fence.test(lines[i])) { code.push(lines[i]); i++; }
        i++;
        out.push("<pre><code>" + escapeHtml(code.join("\n")) + "</code></pre>");
        continue;
      }

      if ((m = line.match(RE.heading))) {
        flush();
        var level = Math.min(Math.max(m[1].length, 2), 4);
        out.push("<h" + level + ">" + inline(m[2]) + "</h" + level + ">");
        i++; continue;
      }

      if (RE.hr.test(line) && !RE.ul.test(line.replace(/^(\s*)[-*]\s[-*]/, "x"))) {
        flush(); out.push("<hr>"); i++; continue;
      }

      if (line.indexOf("|") !== -1 && i + 1 < lines.length && RE.tableSep.test(lines[i + 1])) {
        flush();
        var head = splitRow(line), rows = [];
        i += 2;
        while (i < lines.length && lines[i].indexOf("|") !== -1 && lines[i].trim()) { rows.push(splitRow(lines[i])); i++; }
        out.push('<div class="table-wrap"><table><thead><tr>' + head.map(function (c) { return "<th>" + inline(c) + "</th>"; }).join("") +
          "</tr></thead><tbody>" + rows.map(function (r) {
            return "<tr>" + head.map(function (_, k) { return "<td>" + inline(r[k] || "") + "</td>"; }).join("") + "</tr>";
          }).join("") + "</tbody></table></div>");
        continue;
      }

      if (RE.quote.test(line)) {
        flush();
        var q = [];
        while (i < lines.length && (m = lines[i].match(RE.quote))) { q.push(m[1]); i++; }
        out.push("<blockquote>" + render(q.join("\n")) + "</blockquote>");
        continue;
      }

      if (RE.ul.test(line) || RE.ol.test(line)) {
        flush();
        var list = renderList(lines, i);
        out.push(list.html);
        i = list.next;
        continue;
      }

      para.push(line.trim());
      i++;
    }
    flush();
    return out.join("");
  }

  Somon.markdown = { render: render };
})();
