"""Unit tests for interval_test.py acceptance logic (no solver)."""
import sys, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent))
import interval_test as it
assert it.cell_threshold('Intent_to_Stay_12mo') == 1.0 and it.cell_threshold('Likelihood_to_Recommend_Company') == 2.5
# individuals
assert it.classify_individual(3.1, 4.1) == (1, 'FAIL')                      # width 1.0, one integer
assert it.classify_individual(3.0, 4.0) == (2, 'ELEVATED')
assert it.classify_individual(2.9999999, 4.0000001) == (2, 'ELEVATED')      # solver noise within TOL
assert it.classify_individual(1.0, 5.0) == (5, 'PROVISIONAL_PASS')
assert it.classify_individual(3.2, 3.8)[1] == 'MODEL_ERROR'                 # no integer: impossible for true data
assert it.classify_individual(3.0000004, 3.9999996) == (2, 'ELEVATED')      # tolerance keeps 3 and 4
# cells: decision on unrounded width with tolerance
assert it.classify_cell(2.0, 3.0, 4, 'Intent_to_Stay_12mo') == 'PASS_LP'
assert it.classify_cell(2.0, 2.9999995, 4, 'Intent_to_Stay_12mo') == 'PASS_LP'   # within TOL of 1.0
assert it.classify_cell(2.0, 2.998, 4, 'Intent_to_Stay_12mo') == 'FAIL'          # rounds to 1.00 at 2 dp but fails
assert it.classify_cell(2.0, 4.0, 4, 'Likelihood_to_Recommend_Company') == 'FAIL'  # 2.0 < 2.5 on 0-10
assert it.classify_cell(2.0, 4.6, 4, 'Likelihood_to_Recommend_Company') == 'PASS_LP'
assert it.classify_cell(3.1, 4.3, 1, 'Intent_to_Stay_12mo') == 'FAIL'             # n=1: width ok but single integer
print('interval logic tests: 13 passed')
