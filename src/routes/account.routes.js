
const express=require("express")
const authMiddleware=require("../middleware/auth.middleware")
const accountController=require("../controllers/account.controller")

const router=express.Router()

//post method :/api/accounts/. create new account
//protected route

router.post("/",authMiddleware.authMiddleware,accountController.createAccountController) //for middleware and create account

//get /api/accounts/
//get all accounts of th e logged in user
//protected Route

router.get("/",authMiddleware.authMiddleware,accountController.getUserAccountsController)

//get : /api/accounts/balance/:accountId

router.get("/balance/:accountId",authMiddleware.authMiddleware,accountController.getAccountBalanceController)

module.exports=router