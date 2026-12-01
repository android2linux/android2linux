# A VM's screen: its virtual GPU prefers 1280x800; 1920x1200 is the closest of its modes to a
# MacBook's 16:10 screen, where the window shows it.
{ ... }:
{
  carlos.session.outputMode = "1920x1200";
}
