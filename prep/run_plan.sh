#!/bin/bash
# Approved interval-test plan (Kevin 2026-12-20). Restartable: each item skips finished targets.
F=/mnt/project-files/capstone/v9_3_1_final
cd "$(dirname "$0")/.."
run() { python3 -I -W ignore prep/interval_test.py $F "$@" 4 > /dev/null 2>>evidence/interval/run_errors.log; }
for m in Job_Satisfaction Manager_Relationship Growth_Opportunities Work_Life_Balance Pay_Benefits Likelihood_to_Recommend_Company Trust_in_Leadership Engagement_Score Recognition; do
  [ -f evidence/interval/ds6_${m}_all_all.summary.json ] || run DS6 $m all all || exit 1; done
for m in Onboarding_Experience Role_Clarity Training_Quality Manager_Support_First90Days Feeling_Welcome Preparedness_to_Perform First_Year_Intent_to_Stay; do
  [ -f evidence/interval/ds5_${m}_all_all.summary.json ] || run DS5 $m all all || exit 1; done
for m in Engagement_Score Job_Satisfaction Growth_Opportunities Recognition Work_Life_Balance Trust_in_Leadership Intent_to_Stay_12mo Manager_Relationship Pay_Benefits; do
  [ -f evidence/interval/ds4_${m}_all_none.summary.json ] || run DS4 $m all none || exit 1; done
for m in Intent_to_Stay_12mo Engagement_Score; do
  [ -f evidence/interval/ds4_${m}_none_risk.summary.json ] || run DS4 $m none risk || exit 1; done
for m in Job_Satisfaction Growth_Opportunities Recognition Work_Life_Balance Trust_in_Leadership Manager_Relationship Pay_Benefits; do
  [ -f evidence/interval/ds4_${m}_none_risk1000.summary.json ] || run DS4 $m none risk:1000 || exit 1; done
echo PLAN_COMPLETE
