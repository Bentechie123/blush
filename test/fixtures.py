"""Makes a folder of pretend Mac apps (real plists, real icons) to test against."""
import io, os, plistlib, struct, sys
from PIL import Image, ImageDraw
root = sys.argv[1]
A = "com.apple."
APPS = [("Safari", A+"Safari"), ("Messages", A+"MobileSMS"), ("Mail", A+"mail"), ("Maps", A+"Maps"), ("Photos", A+"Photos"), ("FaceTime", A+"FaceTime"),
 ("Calendar", A+"iCal"), ("Contacts", A+"AddressBook"), ("Reminders", A+"reminders"), ("Notes", A+"Notes"), ("TV", A+"TV"), ("Music", A+"Music"),
 ("Podcasts", A+"podcasts"), ("App Store", A+"AppStore"), ("System Preferences", A+"systempreferences"), ("Books", A+"iBooksX"), ("Calculator", A+"calculator"),
 ("Chess", A+"Chess"), ("Home", A+"Home"), ("Photo Booth", A+"PhotoBooth"), ("Stocks", A+"stocks"), ("Voice Memos", A+"VoiceMemos"), ("Preview", A+"Preview"),
 ("TextEdit", A+"TextEdit"), ("GarageBand", A+"garageband10"), ("iMovie", A+"iMovieApp"), ("Keynote", A+"iWork.Keynote"), ("Pages", A+"iWork.Pages"), ("Numbers", A+"iWork.Numbers"),
 ("Find My", A+"findmy"), ("Image Capture", A+"Image_Capture"), ("QuickTime Player", A+"QuickTimePlayerX"), ("Shortcuts", A+"shortcuts"), ("Stickies", A+"Stickies"), ("Dictionary", A+"Dictionary"),
 ("Google Chrome", "com.google.Chrome"), ("Spotify", "com.spotify.client"), ("Star Pal", "test.star"), ("Moon Diary", "test.moon"), ("Blob", "test.blob"), ("Zed <b>&'\"", "test.odd"), ("Plain", "test.plain")]
UTIL = [("Terminal", A+"Terminal"), ("Activity Monitor", A+"ActivityMonitor"), ("Disk Utility", A+"DiskUtility"), ("Screenshot", A+"screenshot.launcher"), ("Console", A+"Console"), ("Grapher", A+"grapher"),
 ("Audio MIDI Setup", A+"audio.AudioMIDISetup"), ("Keychain Access", A+"keychainaccess")]

def art(kind):
    im = Image.new("RGBA", (512, 512)); d = ImageDraw.Draw(im)
    if kind == "blob": d.ellipse((70, 90, 440, 430), fill=(40, 120, 220, 255)); d.ellipse((150, 150, 260, 260), fill=(250, 250, 250, 255))
    else:
        bg, fg = ((250, 250, 250, 255), (230, 60, 60, 255)) if kind == "star" else ((25, 25, 60, 255), (250, 230, 140, 255)) if kind == "moon" else ((90, 90, 90, 255),) * 2
        d.rounded_rectangle((50, 50, 462, 462), 92, fill=bg)
        if kind == "star": d.polygon([(256, 120), (295, 215), (395, 220), (315, 280), (345, 380), (256, 322), (167, 380), (197, 280), (117, 220), (217, 215)], fill=fg)
        if kind == "moon": d.ellipse((150, 140, 370, 360), fill=fg); d.ellipse((220, 110, 420, 310), fill=bg)
    b = io.BytesIO(); im.save(b, "PNG"); return b.getvalue()

def icns(png): return b"icns" + struct.pack(">I", len(png) + 16) + b"ic09" + struct.pack(">I", len(png) + 8) + png

for i, (name, bid) in enumerate(APPS + UTIL):
    base = os.path.join(root, "Utilities" if i >= len(APPS) else "", name + ".app", "Contents")
    os.makedirs(base + "/Resources", exist_ok=True)
    info = {"CFBundleIdentifier": bid, "CFBundleIconFile": "AppIcon", "LSApplicationCategoryType": "public.app-category.games" if name == "Blob" else "public.app-category.utilities",
            "Nested": {"list": [1, True, 2.5, b"xx", "é"]}, "Big": list(range(300))}
    with open(base + "/Info.plist", "wb") as f: plistlib.dump(info, f, fmt=plistlib.FMT_BINARY if i % 2 else plistlib.FMT_XML)
    kind = bid.split(".")[-1]
    with open(base + "/Resources/AppIcon.icns", "wb") as f: f.write(icns(art(kind)))
os.makedirs(root + "/Broken.app/Contents", exist_ok=True)
open(root + "/Broken.app/Contents/Info.plist", "w").write("<plist><dict><key>oops")
os.makedirs(root + "/Empty.app", exist_ok=True)
