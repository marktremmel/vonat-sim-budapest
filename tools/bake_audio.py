#!/usr/bin/env python3
"""Transcode compact real recorded SFX from /Volumes/T7/Game Assets into
web/data/audio/sfx/*.mp3 for Szob-fele (Run 7).

All outputs are mono 22.05 kHz 48 kbps MP3s normalized cleanly so total audio
overhead stays well under 350 KB while replacing synthetic beeps/loops with
real Budapest Metro 81-717, GGBot vehicle, Okutasan station & FilmCow SFX.
"""
import os, subprocess, tempfile, shutil, zipfile

T7 = "/Volumes/T7/Game Assets"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "data", "audio", "sfx")
FFMPEG = "/usr/local/bin/ffmpeg"

def transcode(src, dst, max_sec=None, trim_silence=False, loop_fade=False):
    af = []
    if trim_silence:
        af.append("silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.02")
    af.append("loudnorm=I=-16:TP=-1.5:LRA=11")
    if loop_fade and max_sec:
        af.append(f"afade=t=in:st=0:d=0.05,afade=t=out:st={max(0.1, max_sec - 0.08):.2f}:d=0.08")
    cmd = [FFMPEG, "-y", "-i", src]
    if max_sec:
        cmd += ["-t", f"{max_sec:.2f}"]
    cmd += ["-ac", "1", "-ar", "22050", "-b:a", "48k", "-af", ",".join(af), dst]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"ffmpeg failed for {src}: {r.stderr[-300:]}")

def main():
    if not os.path.isdir(T7):
        raise SystemExit(f"Missing T7 asset drive: {T7}")
    os.makedirs(OUT, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        metro_zip = os.path.join(T7, "3D CEE Vehicles/Metrowagonmash_81-7172M_OpenBVE.zip")
        okut_zip = os.path.join(T7, "urban-train-ambience-pack-okutasan-free.zip")
        gg_dir = os.path.join(T7, "07_3D_Retro_PSX_N64/PSX_Style_Cars_by_GGBot_(August2023)/Sound effects")
        fc_dir = os.path.join(T7, "10_Audio_SFX/FilmCow Recorded SFX")

        jobs = []
        with zipfile.ZipFile(metro_zip) as zm:
            for out_name, member, max_s, trim, loop in [
                ("metro_motor.mp3", "metro_sound/sound_81m/Run3.wav", 2.6, False, True),
                ("metro_door_open.mp3", "metro_sound/sound_81m/dooropn.wav", 2.2, True, False),
                ("metro_door_close.mp3", "metro_sound/sound_81m/doorcls.wav", 2.2, True, False),
                ("metro_klaxon.mp3", "metro_sound/sound_81m/Klaxon0.wav", 1.5, True, False),
                ("metro_flange.mp3", "metro_sound/sound_81m/Flange0.wav", 1.8, True, False),
                ("metro_air.mp3", "metro_sound/sound_81m/AirZero.wav", 1.4, True, False),
            ]:
                p = os.path.join(tmp, os.path.basename(member))
                with open(p, "wb") as f:
                    f.write(zm.read(member))
                jobs.append((p, out_name, max_s, trim, loop))

        with zipfile.ZipFile(okut_zip) as zo:
            p = os.path.join(tmp, "StationBell.wav")
            with open(p, "wb") as f:
                f.write(zo.read("Train Station Ambience/Station Bell.wav"))
            jobs.append((p, "station_bell.mp3", 1.8, True, False))

        jobs += [
            (os.path.join(gg_dir, "Car_Engine_Loop.ogg"), "car_engine.mp3", 2.4, False, True),
            (os.path.join(gg_dir, "Car_Horn.ogg"), "car_horn.mp3", 1.2, True, False),
            (os.path.join(gg_dir, "Car_Door_Close.ogg"), "car_door.mp3", 1.0, True, False),
            (os.path.join(fc_dir, "crashing through debris 1.wav"), "impact_smash.mp3", 1.1, True, False),
            (os.path.join(fc_dir, "splash 1.wav"), "water_splash.mp3", 1.3, True, False),
        ]

        tot = 0
        for src, out_name, max_s, trim, loop in jobs:
            dst = os.path.join(OUT, out_name)
            transcode(src, dst, max_s, trim, loop)
            sz = os.path.getsize(dst)
            tot += sz
            print(f"  {out_name:22s} {sz/1024:5.1f} KB")
        print(f"Total audio sfx: {len(jobs)} files, {tot/1024:.1f} KB")

if __name__ == "__main__":
    main()
