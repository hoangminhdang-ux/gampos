#!/bin/sh
# Biên dịch GAM Print cho Windows, ra public/gam-print.exe
cd "$(dirname "$0")" && mcs -langversion:5 -target:winexe -platform:anycpu -optimize+ -win32icon:gam.ico -out:../public/gam-print.exe -r:System.Drawing,System.Windows.Forms,System.Web.Extensions GamPrint.cs
