#!/bin/bash
# Repair-option experiments (evidence only; production files untouched). Worst measure per survey, full cells + all individuals.
F=/mnt/project-files/capstone/v9_3_1_final
cd "$(dirname "$0")/.."
run() { python3 -I -W ignore prep/interval_test.py $F "$@" 4 > /dev/null 2>>evidence/interval/run_errors.log; }
for sm in "DS6 Manager_Relationship" "DS5 Manager_Support_First90Days"; do
  set -- $sm; s=$1; m=$2; t=evidence/interval/${s,,}_${m}_all_all
  [ -f ${t}_dp1.summary.json ] || KPC_EXP_DP=1 run $s $m all all || exit 1
  [ -f ${t}_noattrDepartment.summary.json ] || KPC_EXP_NOATTR=Department run $s $m all all || exit 1
  [ -f ${t}_dp1_noattrDepartment.summary.json ] || KPC_EXP_DP=1 KPC_EXP_NOATTR=Department run $s $m all all || exit 1
  [ -f ${t}_noattrDepartment-Division.summary.json ] || KPC_EXP_NOATTR=Department,Division run $s $m all all || exit 1
  [ -f ${t}_levelsCompany-BU.summary.json ] || KPC_EXP_LEVELS=Company,BU run $s $m all all || exit 1
done
echo EXP_COMPLETE
