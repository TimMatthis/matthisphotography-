--[[
  website_publish.lua: "publish to website" export target for darktable.

  How it works
    * Tag photos  website|<gallery name>   (e.g. website|Birds, website|02 Big cats)
      A leading number like "02 " sets gallery order and is hidden on the site.
    * Tag photos  website|featured  to put them in the home page hero rotation.
    * Optional:   places|<somewhere>  shows as the location on the site.
    * Title and description (metadata editor) are shown with the photo when set.
      Line breaks in the description are kept.
    * Select photos, pick "publish to website" in the export module, export.
      The script copies the JPEGs into <site folder>/photos/img/, rebuilds
      photos/manifest.json from every website-tagged image in your library,
      deletes files for photos you have untagged, then commits and pushes
      with git so the live site updates in about a minute.
    * "rebuild & push without exporting" (button in the export module) applies
      tag, title and order changes without re-exporting any pixels.

  Install: see darktable/README.md in the site repo (setup.ps1 does it for you).
]]

local dt = require "darktable"

local MOD = "website_publish"
local TAG_ROOT = "website|"
local FEATURED = "featured"
local MAX_EDGE = 2400
local is_windows = dt.configuration.running_os == "windows"
local SEP = is_windows and "\\" or "/"

-- ---------------------------------------------------------------- prefs

dt.preferences.register(MOD, "site_dir", "directory",
  "website: site folder",
  "the local git clone of your website repo", "")
dt.preferences.register(MOD, "push", "bool",
  "website: push to GitHub after publishing",
  "commit and push the site folder with git after each publish", true)

local function site_dir()
  local d = dt.preferences.read(MOD, "site_dir", "directory") or ""
  return (d:gsub("[\\/]+$", ""))
end
local function want_push() return dt.preferences.read(MOD, "push", "bool") end

-- ---------------------------------------------------------------- helpers

local function join(...) return table.concat({ ... }, SEP) end

local function exists(path)
  local f = io.open(path, "rb")
  if f then f:close() return true end
  return false
end

local function run(cmd)
  if dt.control and dt.control.execute then return dt.control.execute(cmd) end
  return os.execute(cmd)
end

local function mkdir(path)
  if is_windows then run('if not exist "' .. path .. '" mkdir "' .. path .. '"')
  else run('mkdir -p "' .. path .. '"') end
end

local function copy_file(src, dst)
  local i = io.open(src, "rb"); if not i then return false end
  local data = i:read("*a"); i:close()
  local o = io.open(dst, "wb"); if not o then return false end
  o:write(data); o:close()
  return true
end

local function move_file(src, dst)
  os.remove(dst)
  if os.rename(src, dst) then return true end
  if copy_file(src, dst) then os.remove(src) return true end
  return false
end

-- read pixel size from a JPEG's SOF header
local function jpeg_size(path)
  local f = io.open(path, "rb"); if not f then return nil end
  local function byte() local b = f:read(1); return b and b:byte() end
  if byte() ~= 0xFF or byte() ~= 0xD8 then f:close() return nil end
  while true do
    local b = byte()
    while b and b ~= 0xFF do b = byte() end
    while b == 0xFF do b = byte() end
    if not b then break end
    local marker = b
    local len = byte() * 256 + byte()
    if (marker >= 0xC0 and marker <= 0xCF) and marker ~= 0xC4 and marker ~= 0xC8 and marker ~= 0xCC then
      byte()
      local h = byte() * 256 + byte()
      local w = byte() * 256 + byte()
      f:close()
      return w, h
    end
    f:seek("cur", len - 2)
  end
  f:close()
  return nil
end

local function json_str(s)
  s = tostring(s or "")
  s = s:gsub('[%c"\\]', function(c)
    local map = { ['"'] = '\\"', ["\\"] = "\\\\", ["\n"] = "\\n", ["\r"] = "\\r", ["\t"] = "\\t" }
    return map[c] or string.format("\\u%04x", c:byte())
  end)
  return '"' .. s .. '"'
end

local function json_obj(t, keys)
  local parts = {}
  for _, k in ipairs(keys) do
    local v = t[k]
    if v ~= nil and v ~= "" then
      if type(v) == "number" then parts[#parts + 1] = json_str(k) .. ":" .. string.format("%d", v)
      else parts[#parts + 1] = json_str(k) .. ":" .. json_str(v) end
    end
  end
  return "{" .. table.concat(parts, ",") .. "}"
end

local function slugify(s)
  s = s:lower():gsub("[^%w]+", "-"):gsub("^-+", ""):gsub("-+$", "")
  return s ~= "" and s or "gallery"
end

local function trim(s) return (tostring(s or ""):gsub("^%s+", ""):gsub("%s+$", "")) end

-- "02 Big cats" -> sort key "02 Big cats", display "Big cats"
local function gallery_display(name)
  local d = name:gsub("^%d+[%s%._-]+", "")
  return trim(d)
end

local function fmt_shutter(t)
  if not t or t <= 0 then return nil end
  if t >= 1 then return string.format("%gs", math.floor(t * 10 + 0.5) / 10) end
  return "1/" .. math.floor(1 / t + 0.5)
end

local function fmt_date(s)
  if not s or s == "" then return nil end
  local y, m, d = s:match("^(%d%d%d%d)[:%-](%d%d)[:%-](%d%d)")
  if y then return y .. "-" .. m .. "-" .. d end
  return nil
end

local function safe(img, field)
  local ok, v = pcall(function() return img[field] end)
  if ok then return v end
  return nil
end

-- website galleries and place for one image
local function website_info(img)
  local galleries, featured, place = {}, false, nil
  for _, t in ipairs(dt.tags.get_tags(img)) do
    local name = t.name
    if name:sub(1, #TAG_ROOT) == TAG_ROOT then
      local g = trim(name:sub(#TAG_ROOT + 1):match("^[^|]+") or "")
      if g:lower() == FEATURED then featured = true
      elseif g ~= "" then galleries[#galleries + 1] = g end
    elseif name:sub(1, 7) == "places|" then
      place = name:match("([^|]+)$")
    end
  end
  return galleries, featured, place
end

local function is_website_image(img)
  local g, f = website_info(img)
  return #g > 0 or f
end

-- every image in the library that has a website tag
local function website_images()
  local seen, list = {}, {}
  for _, t in ipairs(dt.tags) do
    if t.name:sub(1, #TAG_ROOT) == TAG_ROOT then
      for _, img in ipairs(dt.tags.get_tagged_images(t)) do
        if not seen[img.id] then seen[img.id] = true; list[#list + 1] = img end
      end
    end
  end
  return list
end

-- ---------------------------------------------------------------- build

local function rebuild(dir)
  local photos_dir = join(dir, "photos")
  local img_dir = join(photos_dir, "img")
  mkdir(img_dir)

  local galleries, order, featured = {}, {}, {}
  local keep = {}

  for _, img in ipairs(website_images()) do
    local file = join(img_dir, img.id .. ".jpg")
    if exists(file) then
      keep[img.id] = true
      local gs, is_feat, place = website_info(img)
      local w, h = jpeg_size(file)
      local ap = safe(img, "exif_aperture")
      local fl = safe(img, "exif_focal_length")
      local iso = safe(img, "exif_iso")
      local cam = trim((safe(img, "exif_maker") or "") .. " " .. (safe(img, "exif_model") or ""))
      local p = {
        src = "photos/img/" .. img.id .. ".jpg", w = w, h = h,
        title = trim(safe(img, "title")),
        description = trim((tostring(safe(img, "description") or "")):gsub("\r\n?", "\n")),
        date = fmt_date(safe(img, "exif_datetime_taken")),
        camera = cam, lens = trim(safe(img, "exif_lens")),
        focal = (fl and fl > 0) and (math.floor(fl + 0.5) .. "mm") or nil,
        aperture = (ap and ap > 0) and string.format("f/%g", math.floor(ap * 10 + 0.5) / 10) or nil,
        shutter = fmt_shutter(safe(img, "exif_exposure")),
        iso = (iso and iso > 0) and tostring(math.floor(iso + 0.5)) or nil,
        place = place,
        _rating = safe(img, "rating") or 0,
      }
      for _, g in ipairs(gs) do
        if not galleries[g] then galleries[g] = {}; order[#order + 1] = g end
        table.insert(galleries[g], p)
      end
      if is_feat then featured[#featured + 1] = p end
    end
  end

  -- delete exports of photos that are no longer tagged for the website
  local removed = 0
  local idx = io.open(join(photos_dir, "index.txt"), "r")
  if idx then
    for line in idx:lines() do
      local id = tonumber(line)
      if id and not keep[id] then
        if os.remove(join(img_dir, id .. ".jpg")) then removed = removed + 1 end
      end
    end
    idx:close()
  end
  idx = io.open(join(photos_dir, "index.txt"), "w")
  local ids = {}
  for id in pairs(keep) do ids[#ids + 1] = id end
  table.sort(ids)
  for _, id in ipairs(ids) do idx:write(id, "\n") end
  idx:close()

  -- newest first inside each gallery
  local function by_date(a, b) return (a.date or "") > (b.date or "") end
  table.sort(order, function(a, b) return a:lower() < b:lower() end)

  local keys = { "src", "w", "h", "title", "description", "date", "camera", "lens", "focal", "aperture", "shutter", "iso", "place" }
  local out = {}
  out[#out + 1] = '{"generated":' .. json_str(os.date("%Y-%m-%d %H:%M")) .. ',"featured":['
  table.sort(featured, by_date)
  local fp = {}
  for _, p in ipairs(featured) do fp[#fp + 1] = json_obj(p, keys) end
  out[#out + 1] = table.concat(fp, ",") .. '],"galleries":['
  local gp = {}
  local total = 0
  for _, g in ipairs(order) do
    local list = galleries[g]
    table.sort(list, by_date)
    local cover = list[1]
    for _, p in ipairs(list) do if p._rating > cover._rating then cover = p end end
    local ps = {}
    for _, p in ipairs(list) do ps[#ps + 1] = json_obj(p, keys) end
    total = total + #list
    local name = gallery_display(g)
    gp[#gp + 1] = '{"slug":' .. json_str(slugify(name)) .. ',"name":' .. json_str(name) ..
      ',"cover":' .. json_obj(cover, keys) .. ',"photos":[' .. table.concat(ps, ",") .. "]}"
  end
  out[#out + 1] = table.concat(gp, ",") .. "]}\n"

  local mf = io.open(join(photos_dir, "manifest.json"), "w")
  mf:write(table.concat(out))
  mf:close()
  return #order, total, removed
end

local function push(dir)
  local q = '"' .. dir .. '"'
  local msg = '"Publish from darktable ' .. os.date("%Y-%m-%d %H:%M") .. '"'
  run("git -C " .. q .. " add -A")
  run("git -C " .. q .. " commit -q -m " .. msg)
  -- pick up any site changes made elsewhere before pushing
  run("git -C " .. q .. " pull -q --rebase -X theirs")
  local r = run("git -C " .. q .. " push -q")
  return r == 0 or r == true
end

local function publish(exported)
  local dir = site_dir()
  if dir == "" or not exists(join(dir, "index.html")) then
    dt.print("website: set the site folder first (export module, publish to website)")
    return
  end
  local moved = 0
  if exported then
    local img_dir = join(dir, "photos", "img")
    mkdir(img_dir)
    for img, file in pairs(exported) do
      if move_file(file, join(img_dir, img.id .. ".jpg")) then moved = moved + 1 end
    end
  end
  local ng, np, removed = rebuild(dir)
  local msg = string.format("website: %d new, %d removed, %d photos in %d galleries", moved, removed, np, ng)
  if want_push() then
    dt.print(msg .. ", pushing...")
    if push(dir) then dt.print(msg .. ". Pushed, live in about a minute.")
    else dt.print(msg .. ". Push FAILED: open the site folder in a terminal and run git push to see why.") end
  else
    dt.print(msg .. " (not pushed)")
  end
end

-- ---------------------------------------------------------------- UI

local folder_btn = dt.new_widget("file_chooser_button") {
  title = "choose your website folder",
  is_directory = true,
  value = site_dir(),
  changed_callback = function(w) dt.preferences.write(MOD, "site_dir", "directory", w.value) end,
}
local push_chk = dt.new_widget("check_button") {
  label = "push to GitHub when done",
  value = want_push(),
  clicked_callback = function(w) dt.preferences.write(MOD, "push", "bool", w.value) end,
}
local rebuild_btn = dt.new_widget("button") {
  label = "rebuild & push without exporting",
  tooltip = "apply tag, title and caption changes, and remove untagged photos, without re-exporting",
  clicked_callback = function() publish(nil) end,
}
local widget = dt.new_widget("box") {
  orientation = "vertical",
  dt.new_widget("label") { label = "site folder" },
  folder_btn, push_chk, rebuild_btn,
}

local function supported(storage, format)
  local ext = format.extension
  return ext == "jpg" or ext == "jpeg"
end

local function initialize(storage, format, images, high_quality, extra_data)
  pcall(function()
    if format.max_width == 0 or format.max_width > MAX_EDGE then format.max_width = MAX_EDGE end
    if format.max_height == 0 or format.max_height > MAX_EDGE then format.max_height = MAX_EDGE end
  end)
  local mw, mh = 0, 0
  pcall(function() mw, mh = format.max_width, format.max_height end)
  if mw == 0 or mh == 0 or mw > MAX_EDGE * 1.5 or mh > MAX_EDGE * 1.5 then
    dt.print("website: set size to 2400 x 2400 in the export module first (full-size files are too big for the web)")
    return {}
  end
  local list, skipped = {}, 0
  for _, img in ipairs(images) do
    if is_website_image(img) then list[#list + 1] = img else skipped = skipped + 1 end
  end
  if skipped > 0 then
    dt.print(string.format("website: skipping %d photo(s) without a website|... tag", skipped))
  end
  return list
end

local function store(storage, image, format, filename, number, total, high_quality, extra_data)
  dt.print(string.format("website: exported %d / %d", number, total))
end

local function finalize(storage, image_table, extra_data)
  publish(image_table)
end

dt.register_storage(MOD, "publish to website", store, finalize, supported, initialize, widget)

dt.register_event(MOD .. "_rebuild", "shortcut", function() publish(nil) end,
  "website: rebuild and push without exporting")

local script_data = {}
script_data.destroy = function() dt.destroy_storage(MOD) end
return script_data
